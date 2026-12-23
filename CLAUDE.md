# CLAUDE.md · Pizarra táctica animada de fútbol

Memoria del proyecto para cualquier sesión futura. El guion original completo lo tiene Darío; aquí
está su resumen, las decisiones tomadas y el estado de cada fase. **Léelo entero antes de tocar
nada** y lee también `AGENTS.md` (Next.js 16.5 tiene cambios respecto a lo que conoces: consulta
`node_modules/next/dist/docs/` antes de usar una API de Next).

## Cómo trabajamos (reglas del guion)

1. **Una fase cada vez.** Al terminarla: qué se ha hecho, cómo probarlo en la tablet y en el
   portátil (pasos concretos) y la lista de criterios de aceptación. No empezar la siguiente hasta
   que Darío confirme todos los criterios.
2. **Git:** commits pequeños y descriptivos. **Desde el 23-dic-2026 (orden de Darío):** se trabaja
   en ramas que NO empiecen por `fase-` (no publican) y **nunca se sube nada a `main` sin su
   permiso** (`main` y todas las `fase-*` publican en la misma web). Etiqueta por fase aprobada.
3. **Despliegue continuo:** cada push a `main` publica en GitHub Pages (workflow
   `.github/workflows/desplegar.yml`); las ramas `fase-*` también publican (en la misma URL).
   Para que Darío pruebe en sus aparatos hay que publicar: pedir permiso antes.
   3b. **Datos de Darío:** no se pueden perder ejercicios, partidos ni clips guardados; si cambia la
   base de datos, migración y prueba con datos antiguos. Repositorio público: nada de vídeos,
   nombres ni datos de niños.
4. **Calidad:** TypeScript estricto, ESLint, Prettier. Vitest para toda la lógica pura (motor,
   geometría, migraciones). Nada de lógica de negocio dentro de componentes de React.
5. **Coste cero:** sin servicios de pago, sin cuentas obligatorias, sin servidor propio.
6. **Preguntar antes de** añadir una dependencia pesada (> ~100 KB comprimida), cambiar una
   decisión del guion o saltarse un criterio de aceptación.
7. Responder a Darío siempre en **español**; la interfaz también en español.

## Visión (resumen)

Pizarra táctica de fútbol de nivel profesional, gratis y sin conexión, para diseñar situaciones de
juego, estructuras posicionales y mecanismos de presión, animarlas por fases y exportarlas a MP4.

- **Dispositivos (actualizado por Darío el 8-dic-2026):** tablet Lenovo Android con Chrome,
  **móvil** y portátil (Chrome o Edge, ratón y teclado). Tiene que ser cómoda en los tres: el móvil
  en vertical pone el campo en vertical.
- Se instala como **PWA** a pantalla completa. Safari en iPad: compatible si se puede, no bloquea.
- Un solo usuario y un dispositivo a la vez; tablet ↔ portátil se sincroniza con un archivo.
- Fútbol 11 (105 × 68 m), **fútbol 7** (Darío juega F7 con su equipo) y **espacio libre**: césped
  sin ninguna línea ni portería, con las medidas que quiera (40 × 30 m por defecto).

**Petición expresa de Darío (8-dic-2026): la pizarra empieza VACÍA.** Él elige el campo (F11, F7,
espacio libre; completo o medio campo) y añade a mano lo que quiera: jugadores, porteros, balón,
conos, picas, **escaleras**, porterías, mini porterías, vallas, aros, muñecos, flechas (pase,
desmarque, conducción), líneas y texto. Nunca cargar 11 contra 11 por defecto; las formaciones
serán solo una opción que él elige. Referencia de estilo de uso: TacticalPad / KlippDraw.

**Seis apuestas diferenciales:** (1) dibujos anclados a jugadores por id que se recalculan en cada
fotograma; (2) animación con trayectorias curvas, retardo y duración por jugador; (3) capas
tácticas automáticas (bloque, último defensor, carriles, intervalos, Voronoi); (4) UX pensada
primero para el dedo; (5) modo presentación y exportación a vídeo sin servidor; (6) formato de
jugada abierto y versionado (JSON), que también usa el asistente para colocar jugadores.

**Fuera de alcance v1:** narración de voz, 3D real, colaboración en tiempo real, nube, dibujar
sobre vídeo de partido, pantalla dividida.

## Stack (decidido)

| Pieza        | Elección                                                                      |
| ------------ | ----------------------------------------------------------------------------- |
| Framework    | Next.js 16.5 (App Router), `output: 'export'`, sin servidor ni rutas de API   |
| Lenguaje     | TypeScript estricto (+ `noUncheckedIndexedAccess`)                            |
| Estilos      | Tailwind CSS 4. Objetivos táctiles ≥ 44 px                                    |
| Lienzo       | Konva + react-konva. Animación moviendo nodos, sin re-render de React         |
| Estado       | Zustand (+ Immer cuando llegue deshacer/rehacer en la Fase 5)                 |
| BD local     | IndexedDB con Dexie, esquema versionado (Fase 4)                              |
| PWA          | Serwist + manifiesto, aviso «Hay una versión nueva» (Fase 1)                  |
| Geometría    | d3-delaunay + utilidades propias en Web Worker (Fase 6)                       |
| Vídeo plan A | WebCodecs `VideoEncoder` H.264 + **Mediabunny** (MP4), render determinista    |
| Vídeo plan B | `MediaRecorder` sobre `canvas.captureStream()` (MP4 si se admite, si no WebM) |
| ffmpeg.wasm  | **No** se incluye                                                             |
| Tests        | Vitest (lógica pura) y Playwright (humo e2e en Chromium)                      |
| Hosting      | GitHub Pages con GitHub Actions (alternativa: Cloudflare Pages)               |

## Arquitectura

Regla principal: **el modelo (datos puros) está separado del renderizado.** `src/core` no importa
React, Konva ni Next (lo impone una regla de ESLint). Animación, vídeo, deshacer y asistente usan el
mismo modelo.

```
app/                  rutas de Next (export estático): / = pizarra editable, /prototipo = Fase 0
src/
  core/               TypeScript puro con tests (sin React, Konva ni Next; lo impone ESLint)
    model/            pizarra.ts (documento versionado), elementos.ts (catálogo, presets, colores),
                      operaciones.ts (recetas de edición), normalizar.ts (validar datos cargados),
                      prototipo/escenaPrototipo (Fase 0)
    asistente/        plan.ts (situaciones, sistemas, plan por defecto), generar.ts (plan → fichas
                      en metros), interpretar.ts (frase en español → plan), aplicar.ts (receta)
    engine/           animacion.ts (línea de tiempo, estadoAnimado(doc, t), estadoDePaso) y
                      estadoEn de la Fase 0
    geometry/         vectores, marcas del campo F11/F7, cámara del editor (horizontal/vertical,
                      completo/medio), flechas (curvas, ondas, puntas), holguras táctiles
    util/             ids
  render/             pintores de canvas puros (campo, elementos, flechas, texto) compartidos por
                      Konva y la exportación de imagen; EditorKonva (escena interactiva);
                      pintarPizarra/exportarImagen; EscenaKonva y pintores del prototipo
  input/              bloqueo de gestos de la página, atajos de teclado
  ui/                 App (rutas por hash: #/ pizarra/biblioteca, #/ejercicio/<id> editor,
                      #/partidos, #/clips, #/jugadores, #/planificador, #/minutos, #/scouting),
                      suite/ (Suite: menú lateral; modulos.tsx: registro de secciones;
                      PaginaModulo: sección en preparación), biblioteca/,
                      editor/ (EditorApp, BarraSuperior, BarraPasos, Paleta, PanelSeleccion,
                      SelectorCampo, DialogoFicha, DialogoTexto, Pista, IconoElemento),
                      DialogoExportacion, prototipo/, iconos SVG propios
  store/              pizarra.ts (Zustand + Immer: documento, historial, selección, herramienta,
                      zoom), diagnostico.ts y exportacion.ts (Fase 0)
  storage/            Dexie v2 (pizarras, miniaturas, ajustes; migración desde v1), biblioteca
                      y autoguardado por ejercicio
  export/             vídeo (Fase 0) y utilidades de descargar/compartir
  diagnostico/        navegador, medidor de FPS, informe (Fase 0)
e2e/                  Playwright: prototipo (tablet) y editor (móvil Pixel 7 y portátil 1440×900)
scripts/              servir-estatico.mjs (sirve out/ en la red local)
```

**Modelo de la pizarra (`schemaVersion: 2`; la v1 se migra al leer):** `Pizarra` = { id, nombre,
tipo entrenamiento|tactica, descripcion, pasos[] (≥ 1), campo {tipo f11|f7|libre,
largo, ancho}, vista completo|medio, orientacion auto|horizontal|vertical, elementos[], flechas[],
textos[] }. `Elemento` = { id, tipo (jugador, balon, cono, pica, escalera, porteria, miniPorteria,
valla, aro, muneco), x, y, rotacion (grados), escala, color, dorsal?, nombre? }. `Flecha` = { id,
tipo pase|desmarque|conduccion|linea|lineaDiscontinua, desde, hasta, control? (Bézier
cuadrática), color, puntas? (final|ambas|ninguna; por defecto final en flechas y ninguna en
líneas), paso? }. `Zona` = { id, forma rect|elipse, x, y (centro), ancho, alto, rotacion, color,
discontinua, relleno, paso? } (medidas reales, no se escalan con el campo). `DibujoLibre` = { id,
puntos[], color, grosor, paso? } (lápiz, simplificado con Ramer–Douglas–Peucker).
`Paso` = { id, duracion (s de la transición desde el anterior), posiciones {idElemento: {x, y,
rotacion?}} }: el primer paso es la colocación base (x, y de los elementos) y cada paso siguiente
guarda solo lo que se mueve (acumulativo). Flechas y textos con `paso` solo se ven en ese paso;
sin `paso`, en todos. `Elemento.perfil` = mostrar hacia dónde mira el jugador (su `rotacion`). Los
tamaños de fichas y material se escalan con `factorTamano(campo)` (raíz del tamaño respecto a F11).

**Modelo de datos (objetivo):** jugada = JSON versionado (`schemaVersion`), coordenadas **en metros**
con origen en una esquina (x a lo largo, y a lo ancho; nunca píxeles), equipos/formaciones como
piezas reutilizables, fases que guardan solo lo que cambia (duración, easing, pausa con texto y por
entidad destino, Bézier, retardo y duración), dibujos anclados por id.

**Motor:** función pura `estadoEn(jugada, t)` usada por la reproducción, el scrubbing y la
exportación: lo que se ve es lo que se exporta. En la Fase 0 los pintores de canvas
(`src/render/pintores.ts`) son los mismos para Konva (vía `sceneFunc`) y para el vídeo.

**Rendimiento:** capas Konva separadas (campo sin escucha de eventos, fichas), `pixelRatio ≤ 2`,
`perfectDrawEnabled: false`, zona táctil de 48 px por ficha (`hitFunc`). Objetivo: 60 fps con
22 jugadores + balón + 3 polígonos en la tablet.

**Gestos previstos:** un dedo en ficha = arrastrar; en césped = lazo; dos dedos = zoom/desplazar;
toque con dos dedos = deshacer; con tres = rehacer; mantener pulsado = menú radial; lápiz = dibuja
siempre. Portátil: V, A, P, espacio, Ctrl+Z / Ctrl+Shift+Z, rueda para zoom.

## Decisiones tomadas durante el desarrollo

- `cacheComponents` y `partialPrefetching` desactivados: Next 16.5 no los admite con `output: 'export'`.
- `trailingSlash: true` (rutas como `/prototipo/index.html`, robusto en cualquier hosting estático).
- `basePath`/`assetPrefix` desde `NEXT_PUBLIC_BASE_PATH`; el workflow lo rellena con la salida de
  `actions/configure-pages`, así funciona con cualquier nombre de repositorio.
- `app/` en la raíz y el resto del código en `src/`, alias `@/*` → `src/*` (como en el guion).
- Sin Google Fonts: fuente del sistema (nada que descargar al compilar ni sin conexión).
- Zustand entra ya en la Fase 0 para el estado de la interfaz (diagnóstico y exportación); es del
  stack decidido y pesa ~1 KB.
- Mediabunny se carga con `import()` al pulsar «Exportar MP4» (chunk aparte, ~45 KB gzip).
- Exportación: candidatos H.264 en orden 1080p → 720p, `prefer-hardware` → `no-preference`, perfiles
  High → Main → Baseline (niveles 4.0 y 3.1). 30 fps, fotograma clave cada 2 s, 8 Mbit/s (1080p) o
  5 Mbit/s (720p), `fastStart: 'in-memory'` (moov al principio). Si WebCodecs falla con una
  configuración se prueba la siguiente y después el plan B. Wake Lock durante la exportación.
- Plan B: MediaRecorder a 1280×720 y 5 Mbit/s, en tiempo real. Botón «Forzar plan B» en el panel
  de diagnóstico para probarlo en dispositivos con WebCodecs.
- El vídeo de prueba de la Fase 0 repite la animación A→B en **ida y vuelta** (A→B→A…) hasta 10 s.
- **Pizarra editable (Fase 1):**
  - Empieza vacía; la paleta inferior tiene Mover · Jugadores · Material · Dibujo. Tocar una
    herramienta deja «modo colocar» (cada toque en el campo añade uno) hasta pulsar «Listo»/Mover
    o volver a tocarla. Al colocar, la zona táctil es solo el dibujo real (para poder poner conos
    juntos); en Mover se amplía hasta 44 px sin pasar de la mitad de la distancia a la vecina.
  - Orientación automática: la que mejor llena la pantalla (F11 completo vertical en el móvil,
    horizontal en tablet/portátil; medio campo con la portería arriba en pantallas apaisadas).
    Medio campo recorta la otra mitad e incluye el círculo central.
  - Jugadores, balón, conos, picas y muñecos se dibujan siempre derechos en pantalla aunque el campo
    gire; escaleras, porterías y vallas giran con el campo. Las porterías se colocan mirando al centro.
  - Tiradores de escalar/girar (Konva Transformer) solo si el objeto mide ≥ 50 px en pantalla; si
    no, tamaño y giro desde el panel. El panel de selección vive en una franja fija sobre la paleta
    para no tapar nunca el campo.
  - Deshacer/rehacer con parches de Immer (tope de 500 pasos). Autoguardado en IndexedDB 600 ms
    después de cada cambio y al ocultar la página; se carga la última pizarra al abrir.
  - Exportar imagen PNG (lado largo 2400 px) con los mismos pintores. En pantallas táctiles con
    Web Share se abre «Compartir» (WhatsApp, Galería); si no, se descarga.
  - Zoom: dos dedos y rueda (1× a 6×); arrastrar el césped desplaza cuando hay zoom; botón «Ver todo».
  - Atajos: Ctrl/Cmd+Z, Ctrl+Shift+Z o Ctrl+Y, Supr, Ctrl+D, Esc, V, flechas para empujar y
    Espacio para reproducir.
  - Categoría «Flechas» (antes «Dibujo», Darío no encontraba las flechas): pase (continua),
    desmarque (discontinua, amarilla), conducción (ondulada), línea, línea discontinua y texto.
    Panel de flecha: tipo (desplegable), puntas (final → doble → sin punta), Curvar/Enderezar,
    ver en todos los pasos, duplicar y borrar.
  - Categoría «Dibujo» (pedida por Darío): lápiz a mano alzada, rectángulo, círculo y texto.
    Zonas: arrastrar de esquina a esquina (un toque = tamaño estándar 14×10 m o círculo de 12 m
    por el factor del campo); por defecto discontinuas, blancas y con relleno suave; se dibujan
    debajo de flechas y jugadores; solo se seleccionan tocando el borde (para poder colocar
    fichas dentro); Transformer libre (8 tiradores, giro). Zonas sin paso por defecto (se ven en
    todos); lápiz y flechas pertenecen al paso en que se dibujan.
- **Biblioteca y animación (Fase 2):**
  - La página principal es «Mis ejercicios». Cada ejercicio se guarda en IndexedDB con su miniatura
    (PNG de 480 px, se rehace en cada guardado y al abrir). Navegación por hash para que «Atrás»
    funcione en el móvil y valga cualquier hosting estático.
  - «Perfil» = orientación corporal del jugador (interpretación de lo que pidió Darío; confirmar).
  - Al añadir un paso se copia el actual; al mover en el paso k solo cambia ese paso y los
    siguientes que no muevan esa ficha. Lo que se añade en cualquier paso aparece en todos.
  - Línea de tiempo: espera inicial 1 s, transición (1,5 s por defecto, 0,5–3 s por paso), espera
    0,8 s en cada paso y 1,5 s al final. Movimiento con aceleración y frenada suaves. Las flechas
    del paso se desvanecen al empezar el movimiento y aparecen las del siguiente al llegar.
  - Al editar el paso k se ven en semitransparente las posiciones del paso k−1 con su trayectoria.
  - La reproducción en pantalla y el vídeo usan el mismo motor y los mismos pintores.
  - Vídeo: tamaño con la forma de la vista y la orientación actual (vertical en el móvil),
    múltiplos de 16 dentro de los límites de H.264 nivel 4.0 (p. ej. 1728×1184 en F7 horizontal,
    1184×1712 en vertical) y 3.1 como alternativa. Nombre del archivo a partir del nombre del ejercicio.
- **Visor de vídeo/imagen (pedido por Darío para explicar en directo):** botón «añadir vídeo o
  imagen» arriba en el editor y en «Mis ejercicios». Abre el selector del sistema (`accept=
"video/*,image/*"`: galería/archivos/cámara en Android, archivos en el portátil). El archivo se
  abre a pantalla completa en un visor (`ui/analisis/VisorMedia`) con reproducir/pausa, ±5 s,
  fotograma a fotograma (1/30 s), barra de posición, velocidad 1×/0,5×/0,25× y pantalla completa.
  Encima se dibuja con lápiz, flecha, flecha discontinua, círculo y rectángulo en 5 colores; goma
  (toca un dibujo), deshacer, borrar todo y captura PNG del fotograma con los dibujos. Dibujar con
  el vídeo en marcha lo pausa. Coordenadas normalizadas al rectángulo del vídeo
  (`core/geometry/anotaciones`). Todo en memoria: ni el vídeo ni los dibujos se guardan (el guion
  dice no guardar vídeos en IndexedDB); si se quiere, más adelante con OPFS. Teclado: Espacio,
  ←/→ fotograma, Mayús+←/→ 5 s, Ctrl+Z, Esc cierra.
- **Asistente gratuito (decisión de Darío, 8-dic-2026): sustituye a la fase de IA con clave de
  Anthropic.** Nada de pagar ni de gastar tokens: todo se calcula en el dispositivo, sin conexión
  ni cuenta. Botón «Asistente» en la paleta y «Empezar con el asistente» con la pizarra vacía.
  - Una sola ventana: frase escrita o dictada arriba («Entender» rellena los botones), vista
    previa y debajo los botones: situación (salida de balón, presión alta, ataque contra defensa,
    partido, rondo, posesión), mi equipo y rival (jugadores de campo, portero, sistema, color),
    cómo defiende (a pares o en su sistema con bloque alto/medio/bajo), medio campo o completo,
    balón, y «añadir a lo que hay / empezar de cero». Se coloca en una sola acción (se deshace
    entera).
  - La frase no es IA: reconoce números (también en letra), sistemas («2-3-1», «1-2-3-1» con el
    1 como portero si suman 7 u 11), «contra/vs/x», palabras de rival (presionando, a pares,
    defensores…), situación, medio campo/completo, colores, «y portero», «fútbol 7/11». Lo que no
    entiende se queda como estaba y se corrige con los botones.
  - Sistemas sin contar el portero (2-3-1 = 6 de campo + portero). «7 jugadores» cuenta al portero.
  - A pares: cada defensor a ~0,6 m de su par (centros a 2 radios + 0,6 m), del lado de su
    portería y un poco hacia dentro. En salida/presión se marca de atrás adelante (el delantero
    queda libre si faltan); en ataque, de delante atrás; si sobran, uno aprieta al portero y el
    resto queda de apoyo.
  - Medio campo = la mitad que ataca hacia x = largo: en salida mi equipo defiende esa portería;
    en ataque la ataca. Si algo cae fuera de la mitad (p. ej. bloque bajo), pasa a campo
    completo y lo avisa.
  - **Modo «Libre»** (pedido por Darío): grupos de cosas sin equipos ni situación. Objetos:
    jugadores (color), comodines (amarillo), porteros (verde), balones, conos, picas, aros, vallas,
    mini porterías, porterías, muñecos, escaleras. Formas: sueltos, en círculo, en fila, alrededor,
    en medio, en las esquinas, enfrentadas. Se coloca en el centro de lo que se ve, en este orden:
    «en medio» en espiral desde el centro (sin pisarse), círculos por fuera de lo anterior, filas,
    porterías enfrentadas mirando al centro, «sueltos» al azar con semilla fija (la vista previa
    no baila) y «alrededor/esquinas» en el rectángulo que encierra todo (esquinas primero).
    Formas por defecto: jugadores sueltos, comodín y balones en medio, conos alrededor, picas,
    aros, vallas y muñecos en fila, porterías enfrentadas.
  - Frase libre: se parte por comas, «y», «con», «más»… y delante de cada número (al dictar no hay
    comas). «un/una/uno» cuenta como 1 solo antes del objeto. Un grupo repetido («5 jugadores
    sueltos … 5 jugadores de color rojo») se une si la repetición añade color o forma. Se activa
    con «libre» o cuando hay material o formas y no hay sistemas, «contra» ni situación.
  - En la ventana, «Libre» muestra una línea por grupo (color, forma ↻, −/+, quitar) y botones
    «+ Jugadores», «+ Conos»…
  - **El asistente abre siempre en «Libre»** (petición de Darío); las situaciones (salida de
    balón, presión…) van en un desplegable. Desde «Libre», una frase de equipos sin situación
    dicha se entiende como salida de balón (o partido si trae dos sistemas) y «5 contra 3» son dos
    grupos de colores sueltos.
  - Dictado: reconocimiento de voz del navegador (`webkitSpeechRecognition`, es-ES; en Chrome
    necesita conexión). **No se corta al callarse**: escucha hasta que Darío vuelve a pulsar el
    micrófono (cada vez que el navegador cierra la sesión por silencio, se vuelve a arrancar y se
    suma el texto; en Android sin modo continuo porque repite frases). Se para solo ante errores
    graves (permiso, red) o 5 reinicios en 3 s. Si no existe, se indica usar el micrófono del
    teclado.
- **Espacio libre = césped sin líneas** (Darío, 9-dic-2026): hubo unas horas un «césped liso»
  aparte y pidió dejar solo uno; el espacio libre ya no dibuja ni el contorno. Lo guardado con
  `tipo: "cesped"` se abre como espacio libre con sus medidas (`normalizar.ts`). `esAMedida(tipo)`
  y `nombreCampo(campo)` («Espacio libre · 30 × 20 m») siguen como helpers.
- **Suite táctica (Darío, 9-dic-2026):** la app pasa a ser una suite con menú lateral. La pizarra
  es la primera sección; Partidos y estadísticas, Clips y patrones y Jugadores están «en
  preparación» con la lista de lo que tendrán (sacada de su guion). Darío quitó «Próximamente»
  (Planificador, Minutos, Scouting/ABP: no sabe si los hará) y pidió un menú más estrecho
  (224 px). Clips ya da acceso al visor de
  vídeo/imagen con dibujo. Menú fijo a partir de 768 px; en el móvil, barra arriba con botón de
  menú. El editor de un ejercicio sigue a pantalla completa, sin menú. **Añadir un módulo = una
  entrada en `MODULOS` (`ui/suite/modulos.tsx`) y su nombre en `MODULOS_SUITE` (`ui/rutas.ts`).**
- **Clips guardados en la app (Darío, 9-dic-2026; cambia la regla del guion de no guardar vídeo
  en IndexedDB):** en el visor, «Inicio» y «Fin» (teclas I y O) marcan un tramo y «Guardar clip»
  pide nombre y carpeta (o crea una nueva). El tramo se recorta con Mediabunny (`export/recortar`,
  `Conversion` con `trim`, copiando sin recodificar: rápido y sin perder calidad; puede empezar en
  el fotograma clave anterior) y se guarda como MP4 en IndexedDB (Dexie v3: `carpetas`, `clips`,
  `videosClip`, `miniaturasClip`; el vídeo aparte para que la lista cargue rápido). Se pide
  almacenamiento persistente al guardar.
  - Los dibujos del visor pertenecen a un momento del vídeo («paradas», `core/clips/clip.ts`): se
    ven en ese instante, al reproducir el vídeo se para solo ahí, y en la barra hay puntos para
    saltar a cada dibujo. Al guardar el clip pasan con tiempos relativos al clip; al abrir un clip
    guardado se pueden cambiar y «Guardar dibujos».
  - Sección «Clips y patrones» (`ui/clips/ModuloClips`): carpetas (crear, renombrar, borrar; sus
    clips pasan a «Sin carpeta»), clips con miniatura (fotograma con dibujos), ver, descargar MP4
    (en el móvil, «Compartir»), renombrar, mover y borrar. Sin nube: cada dispositivo tiene los
    suyos. **Pendiente:** descargar el clip con los dibujos pegados en el vídeo.
- **Descargar clips con dibujos** (`export/clipConDibujos`): recodifica el clip en H.264 (hasta
  1920 px) con Mediabunny (`CanvasSink` → lienzo → `CanvasSource`) y en cada parada congela la
  imagen 3 s con los dibujos pegados. Sin sonido (no casaría con las paradas). «Descargar sin
  dibujos» en el menú del clip.
- **Partidos y estadísticas con la botonera** (Darío, 9-dic-2026; gratis, sin IA):
  - Partido: rival, fecha, F7/F11, colores, 7 inicial y suplentes (dorsales escritos «1 4 5…»,
    nombres opcionales). Dexie v4: `partidos`, `eventos` (partidoId, parte 1|2, t en s desde el
    inicio de la parte, tipo, zona propio|rival, dorsal).
  - Etiquetar «Con vídeo» (vídeo de cada parte elegido en la sesión, solo en memoria; t = tiempo
    del vídeo; la duración de la parte sale del vídeo) o «En directo» (cronómetro por parte,
    guardado en `ajustes`). Botonera: Nosotros (gol, tiro a puerta, tiro fuera, córner, pérdida,
    recuperación, balón largo), Rival (gol, parada de nuestro portero, tiro fuera, córner, balón
    largo) y Posesión (balón nuestro/suyo). Teclas G T F C P R L · 1–5 · N S; Espacio = vídeo o
    cronómetro; Ctrl+Z borra la última. Tarjeta «Última jugada» fija abajo para poner zona y
    dorsal.
  - Estadísticas (`core/partidos/estadisticas`): 1ª/2ª/total; tiros a puerta = gol + tiro a
    puerta (rival: gol + parada); posesión estimada por las jugadas que cambian el balón
    (`posesionDespues`); recuperación tras pérdida = tiempo hasta la siguiente recuperación de la
    misma parte; tramos de 10 min; avisos (tramo con ≥ 3 y ≥ 2× la media del resto en pérdidas,
    tiros o córners en contra; cambios 1ª→2ª en recuperación, pérdidas en campo propio,
    recuperaciones en campo rival, tiros en contra y posesión); por dorsal. Los pases no se
    etiquetan uno a uno (los fallados son pérdidas).
  - Jugadas: buscador con frases (`core/partidos/buscar`), «Ver» abre el visor con el tramo
    (8 s antes, 4 s después) ya marcado para dibujar y guardar; «Guardar clip(s)» recorta sin
    recodificar a la carpeta «vs Rival · fecha».
  - «Jugadores»: tabla por dorsal de todos los partidos o de uno.
- **Analista IA de la app** (Darío, 9-dic-2026: «una herramienta de IA dentro de la app, gratis»):
  motor propio en `core/analista` (no es un modelo de lenguaje; nunca se inventa datos).
  - `entender.ts`: intención (contar, ranking «quién», cuándo/tramo, comparar partes, evolución
    entre partidos, posesión, recuperación tras pérdida, balones largos ganados, patrones,
    informe, puntos fuertes, a mejorar, jugadas) + filtros del buscador (tipo, parte, zona,
    dorsal) + verbos («pierde», «recupera», «nos llegan») + minutos («entre el 10 y el 20»,
    «primeros/últimos N minutos»).
  - `responder.ts`: respuesta con texto, tabla, jugadas, patrones o informe, sobre un partido o
    todos. Balones largos «ganados» = estimado (perdido si en ≤ 6 s hay pérdida o «balón suyo»).
  - `patrones.ts`: pérdidas que acaban en tiro/córner rival en ≤ 20 s, recuperaciones que acaban
    en tiro, jugador que concentra pérdidas, quien más recupera, tiros rivales en los primeros
    5 min de cada parte, balones largos que se pierden/funcionan, córners en contra con remate,
    y los avisos de tramos/partes.
  - `informe.ts`: resultado, resumen, lo que funcionó, a mejorar, jugadores, patrones y
    ejercicios recomendados con una frase del asistente de la pizarra; «Crear en la pizarra»
    crea y abre el ejercicio (`ui/analista/crearEjercicio`). Copiar/descargar el informe (.txt).
  - UI (actualizado): el chat está en la pestaña Estadísticas de cada partido. El analista no «ve» el vídeo: trabaja con las jugadas marcadas (Darío pidió
    darle un vídeo; se le explicó que verlo solo requeriría IA de pago o visión artificial
    pesada y poco fiable con la XbotGo). Entiende «tras córner» (jugadas en los 20 s siguientes). Chat con voz (mismo dictado que el asistente) y sugerencias. Las jugadas de
    una respuesta se ven en el visor o se guardan como clips (`ui/partidos/accionesJugadas`).
  - **«Pack» de cada partido** (pestaña «Análisis y clips»): las respuestas del analista que se
    guardan con «Guardar en el partido» (Dexie v5 `analisis`: pregunta + copia de la respuesta)
    y los clips del partido (`Clip.partidoId`, índice en `clips`). Los clips guardados desde las
    jugadas o desde el visor abierto con «Ver» van a la carpeta del partido y a su pack. La lista
    de partidos muestra cuántos análisis y clips tiene cada uno.
  - **«Analizar con IA» — la IA mira el vídeo (Darío lo aprobó, 9-dic-2026):** gratis y en el
    dispositivo. `vision/analizarVideo.ts`: MediaPipe Object Detector (`@mediapipe/tasks-vision`,
    Apache 2.0; wasm de 15 MB copiado a `public/mediapipe/` por `scripts/copiar-mediapipe.mjs`
    en `prebuild`/`predev`, no se sube al repo; modelo EfficientDet-Lite0 «Rápida» a 3 fps o
    Lite2 «Precisa» a 5 fps, descargado de storage.googleapis.com la primera vez). Por fotograma
    (Mediabunny `CanvasSink`, hasta 1920 px): imagen entera + cuadrícula 3 × 2 de trozos, une
    repetidas, quita a los de más de 2,5× la altura mediana (entrenador, banquillo) y a los
    cortados por abajo (gente pegada a la cámara).
  - Equipos (`core/vision/color.ts`, `equipos.ts`), ajustado con el vídeo de Darío: balance de
    blancos «mundo gris» por fotograma (su cámara lo ponía todo azulado y el granate parecía
    gris); color del pecho = mediana sin césped (el flúor no cuenta como césped); los muy pequeños
    (< 2,6 % del alto) no tienen color. k-medias (4) en un espacio luz / rojo–verde /
    amarillo–azul con el matiz ×3; equipos = la pareja más distinta entre los grupos grandes; qué
    grupo es «mi equipo» se decide **en relación** (el que se diferencia del otro como mi color
    del rival), no por parecido absoluto: en vídeo el rojo sale granate grisáceo. Un grupo cerca
    de un equipo se une a él (sol/sombra); el portero es el grupo que se aparta en la dirección de
    su color. En 4 fotogramas de prueba: la mayoría de granates y blancos bien, árbitro flúor
    aparte; fallan los lejanos borrosos. El informe enseña color elegido → color visto y reparto.
  - Análisis largo: estimación del tiempo restante, Wake Lock, sigue al cambiar de pestaña del
    partido (el componente queda montado y oculto) y en segundo plano (cede turno con
    MessageChannel, no setTimeout, que Chrome frena en pestañas ocultas).
  - Posesión (`core/vision/posesion.ts`): poseedor = jugador más cercano al balón; **si no se ve
    el balón (casi siempre en plano abierto), mayoría de los 3 más cercanos al foco de la cámara**
    (centro de la imagen: la XbotGo sigue el balón). Huecos ≤ 3 s, mayoría de 5, tramos ≥ 0,75 s.
    Jugadas (fuente «ia»): posesión nuestra/suya, pérdidas, recuperaciones («robo antes de 3 s»,
    «recuperación tras pérdida (≤ 6 s)»), salidas de balón (nuestro portero con el balón al
    empezar; etiqueta «conducción») y «tras conducción». Al reanalizar una parte se sustituyen
    sus jugadas de la IA (`reemplazarEventosIA`).
  - Prueba con el vídeo de Darío (lateral, desde una esquina, 1918×1078): el modelo ve 20–38
    personas por imagen (con trozos) pero el balón casi nunca (1 de 16) → de ahí el foco de la
    cámara. Con su cámara en el centro del campo se verá más cerca.
  - **Pantalla del partido (Darío pidió no sobrecargar):** pestañas Vídeo (Analizar con IA +
    marcar a mano), Estadísticas (panel + «Pregunta sobre este partido» + análisis guardados) y
    Jugadas y clips (buscador «salidas de balón», «robos antes de 3 segundos», «con conducción»;
    resumen del grupo «lo que se repite»; etiquetas por jugada; clips del partido). **Se quitó
    la sección y la pestaña «Analista IA».**
  - **«Crear clips con IA» en Clips y patrones** (Darío: «le digo salida de balón y me genera los
    clips»): `ui/clips/ClipsConIA` = elegir partido (o nombrarlo en la frase: «… contra
    Maracena») + el mismo buscador de jugadas (`ui/partidos/Jugadas`, con micrófono) + «Guardar
    las N como clips». Los clips de una búsqueda van a la carpeta «Salidas de balón · vs Maracena»
    (`nombreDeFiltro` en `core/partidos/buscar`) y al pack del partido. Las jugadas con su clip
    recortado no necesitan el vídeo del partido; las demás, sí (lo pide). Las listas se recargan con
    `store/cambiosPartido` al guardar clips o análisis.
  - **Cada jugada queda recortada** (Darío: «cuando le dé a ver me salga el vídeo, que la IA me lo
    haya recortado»): Dexie v6 `videosJugada` (id = jugada, partidoId, MP4 copiado sin recodificar
    de 8 s antes a 4 s después —`tramoDeJugada` en `core/clips/clip`—, miniatura). La IA los
    recorta al terminar de mirar cada parte («Recortando los clips… n de N»,
    `ui/partidos/recortarJugadas`); las marcadas a mano con el vídeo, al marcarlas. En la lista,
    cada jugada con clip lleva su miniatura; «Ver» abre ese clip (se reproduce solo, con el tramo
    entero marcado: `abrir(..., { reproducir, entero })`) y «Guardar como clip» lo copia a la
    carpeta, sin el vídeo del partido. Se borran con la jugada, al reanalizar la parte o con el
    partido. Ocupan espacio en el dispositivo.
  - **Buscador con frases libres** (Darío: «que yo le escriba lo que me dé la gana y lo entienda,
    sin botones»): `entenderBusqueda` en `core/partidos/buscar` = vocabulario amplio (salir
    jugando, envíos largos/pelotazos, nos roban, contraataques = recuperación que acaba en tiro,
    «que acaban en …» → `seguidaDe` en ≤ 20 s, zona alta/su mitad/atrás, minutos «entre el 10 y
    el 20», «últimos 5 minutos», dorsal) y lo que va tras «con/por» se busca en las etiquetas por
    la raíz («conducción» casa con «central conduce»). Devuelve también las palabras que no
    entendió. La pantalla dice «He entendido: …» y nunca deja un 0 sin explicar: si nada lleva
    esa etiqueta enseña las demás y lo dice; si se pide un campo, enseña también las que no lo
    tienen marcado (la IA no sabe el campo; cada jugada tiene «Campo propio / Campo rival»). Se
    quitaron los botones de ejemplo. No es un modelo de lenguaje: lo que no está en el vocabulario
    sale como «No sé qué es: …».
  - Posesión por foco compensando que un equipo se detecte peor (`pesosPorDeteccion`, 0,5–2×).
    En el clip de prueba (esquina, grabación de pantalla de YouTube) la IA solo reconoce como mi
    equipo el 12 % de las personas y el rival el 26 %: posesión no fiable (5 %). Falta probar con
    su cámara en el centro del campo.
  - Resumen de grupo (`core/analista/grupo.ts`): cuántas, cómo acabaron (pérdida ≤ 10 s, tiro ≤
    20 s, tiro rival ≤ 20 s) y lo mismo por etiqueta («Con «conducción»: 7; 5 acabaron en
    pérdida»). Etiquetas rápidas: central conduce, pase al portero, por dentro, por banda, balón
    largo, presión alta, u otra.
  - **Opción pendiente de que Darío la apruebe:** un modelo de lenguaje gratuito que se descarga
    una vez (1–2 GB, WebGPU, PC/portátil) para entender preguntas libres; los números seguirían
    saliendo de este motor. Dependencia pesada (regla 6) y no se puede probar en el entorno de
    Claude Code (sin GPU). La API de Anthropic queda descartada (Darío no quiere pagar; con Pro no
    hay créditos de API).

- **Plan de la IA que entrena Darío** (9-dic-2026: quiere las tres opciones y «una IA muy buena
  que vaya entrenando yo poco a poco»; «haz lo que mejor te parezca»). Orden aceptado; un paso
  cada vez, con criterios de aceptación. Idea central: la IA aprende de sus correcciones, que
  se guardan como «memoria» (exportable a un archivo para no perderla y pasarla entre equipos).
  **Pasos 1, 2 y 3 hechos** (ver abajo; Darío: «tú haz todo y mañana grabo un partido y lo
  ponemos a prueba»); quedan el 4 (IA de lenguaje) y el 5 (tipos de jugada por etiquetas).
  1. **La IA aprende de ti:** antes de analizar, toca unos jugadores («mi equipo», «rival»,
     «portero») y la IA usa esos colores (y los recuerda para la próxima vez con las mismas
     camisetas); revisar jugadas de la IA (bien / mal / falta una) y ajustar los umbrales a su
     cámara con esas revisiones; exportar/importar la memoria.
  2. **XbotGo y partido:** «Cambio» en la botonera (sale/entra → minutos y «con el 5 en el
     campo…»), importar varios vídeos de jugadas de XbotGo a la vez, goles en el análisis (qué
     pasó en los 30 s anteriores; jugar ganando/perdiendo).
  3. **Campo automático** por el giro de la cámara (solo con la cámara en el centro del campo y
     diciendo hacia dónde se ataca en la 1ª parte). Necesita un vídeo suyo así.
  4. **IA de lenguaje local gratuita** (WebLLM, ~1 GB descargado una vez, PC con gráfica) para
     preguntas libres; los datos siguen saliendo de este motor. No se puede probar aquí.
  5. **Reconocer tipos de jugada aprendiendo de sus etiquetas** (paredes, conducción…): huella de
     cada clip con un modelo de imagen gratuito y «se parece a las que etiquetaste como…»;
     mejora cuantas más etiquete. Expectativa honesta: no llega a un sistema profesional
     entrenado con miles de partidos, pero sí a un asistente que acierta cada vez más y que él
     revisa rápido.
- **Paso 1 · la IA aprende de Darío (hecho, 9-dic-2026):**
  - Mirar el vídeo (lento) e interpretar (al instante) van separados: `analizarVideo` devuelve lo
    visto (personas con su color por fotograma, balón, foco) y 60 recortes de jugadores por parte
    (5 momentos × 12, JPEG de 120 px); se guarda en Dexie v7 `vision` (id `partido|parte`).
    `core/vision/interpretar`: `modeloDeEquipos` (con ≥ 2 ejemplos por equipo, supervisado:
    `equiposConEjemplos` = ejemplos + grupos de k-medias de 6 etiquetados por el ejemplo más
    cercano a < 45; si no, se adivina como antes), `interpretarParte` (equipos → posesión →
    jugadas) y `fusionarEventosIA` (al reinterpretar, las jugadas que siguen —mismo tipo, ±1,5 s—
    conservan id, etiquetas, campo, dorsal, revisión y clip; las confirmadas se quedan siempre).
  - «Enséñale a la IA quién es quién» (`ui/partidos/EnsenarEquipos`): rejilla de recortes,
    pincel Mi equipo / Rival / Mi portero / Otro; se abre sola tras el primer análisis si no
    sabe los equipos. Se guarda en `Partido.ensenanza` (id de recorte → equipo) y en la memoria
    por camisetas (`ajustes` «memoria-equipos», clave «colorPropio|colorRival») para partidos
    nuevos con las mismas camisetas. Reinterpreta en ~0,1 s sin el vídeo. En el clip de prueba:
    mi equipo 12 → 19 % de las personas, rival 26 → 37 %, posesión 5 → 29 %.
  - Revisar: ✓ en las jugadas de la IA (`Evento.revision = "bien"`), × = estaba mal (se anota en
    `ajustes` «descartadas-<partido>»), las que faltan se marcan con la botonera. «Entrenar con
    mis revisiones» (`core/vision/entrenar`): prueba 225 combinaciones de `AjustesPosesion`
    (hueco, mínimo de tramo, radio del foco, vecinos que votan) sobre lo visto y se queda con la
    que más aciertos − errores repetidos da (a igualdad, la más parecida a la actual); se guarda
    en `ajustes` «memoria-ajustes» y se usa en todos los partidos. Necesita ≥ 3 cosas revisadas.
    Los tramos de posesión más cortos que el mínimo se quitan (antes también exigía < 3
    fotogramas y el mínimo no servía).
  - Memoria en archivo (`core/vision/memoria`, en Partidos): «Guardar en archivo» (JSON
    `memoria-ia-pizarra` v1: equipos por camisetas + ajustes) y «Cargar archivo» (se une; manda lo
    del archivo). En Playwright, `setFiles` con la ruta de `test-results` no dispara el cambio:
    se pasa el contenido como buffer.
- **Paso 2 · partido (hecho, 9-dic-2026):** «Cambio» en la botonera (tipo `cambio`, tecla X;
  `dorsal` = sale, `Evento.entra` = entra; la tarjeta «Última jugada» pide Sale de los que están
  en el campo y Entra del resto: `enCampoEn`). `core/partidos/minutos`: tramos en el campo por
  parte (la 2ª empieza con los que acabaron la 1ª), minutos y goles/tiros/pérdidas/
  recuperaciones del equipo con él en el campo → tabla «Minutos y con él en el campo» en
  Jugadores. `core/analista/goles`: de dónde vienen los goles (pérdida, córner, balón largo,
  recuperación, salida en los 30 s anteriores) y juego según el marcador (minutos, pérdidas y
  tiros cada 10 min ganando/empatando/perdiendo); entran en los patrones y el analista los
  entiende. «+ Añadir vídeos (XbotGo…)» en los clips del partido e «Importar vídeos» en Clips:
  varios archivos ya recortados se guardan tal cual como clips (`ui/clips/importarVideos`).
- **Paso 3 · campo por el giro de la cámara (hecho, 9-dic-2026):** `core/vision/giro`: perfil de
  columnas (bordes verticales por columna de una copia 192×108 en grises), desplazamiento entre
  fotogramas seguidos por correlación (±64 px; si < 0,3 no se cuenta), giro acumulado en anchos
  de imagen (`FotogramaVisto.giro`); centro del recorrido = media de los percentiles 5 y 95 (si
  gira < 0,3 anchos, no se sabe). Con «¿Cámara en el centro del campo? Sí · en la 1ª atacamos →/←»
  (`Partido.camaraCentro`; la 2ª parte al revés) cada jugada de la IA recibe campo propio/rival
  (`zonaAuto`); el campo que pone Darío manda y no se recalcula. Probado en su clip: el giro sigue
  lo que se ve (gira a la portería izquierda, se queda en la parada y vuelve). Sin vídeo con la
  cámara en el centro aún.
- **Momentos (clips sin repetir, 9-dic-2026; Darío: «hay muchos clips repetidos»):**
  `core/partidos/momentos`: jugadas seguidas (≤ 6 s entre una y otra, momento de ≤ 15 s) son un
  momento = un clip (8 s antes de la primera, 4 s después de la última). La IA recorta un clip por
  momento (se guarda el mismo para cada jugada); la lista enseña una tarjeta por momento («1ª 0:30
  · Pérdida → Recuperación», con ✓/×/campo/etiquetas por jugada) y «Guardar» crea un clip por
  momento. Ajustar el margen con su partido real.
- **Aspecto profesional (Darío, 9-dic-2026: «más profesional, no tan animada»; eligió oscuro
  sobrio y «rojo, pero más profesional, no tan llamativo como el del Granada»):** en
  `app/globals.css` (`@theme`) la paleta `amber` de Tailwind se redefine como un rojo apagado
  (400 = #b0333b para botones, 300 = #cc5860 al pasar, 200 = #e6b4b8 para textos resaltados), el
  fondo pasa de verde a gris casi negro (`bg-fondo` = #0e1116) y las esquinas son algo más rectas
  (xl/2xl/3xl más pequeños). Sobre el acento, texto blanco (antes oscuro). Para cambiar el
  acento: solo `@theme`.
  - Pizarra (eligió «fondo oscuro alrededor, fichas más profesionales, avisos sobrios» y césped
    «sobrio»): `COLORES` en `render/pintores` = verde apagado (#2c5a3b, franjas #295436, borde
    #23432f, líneas al 86 %); alrededor del lienzo, el fondo de la app. Las fichas y el material se
    pintan con `tonoVisible(color)` (`core/model/elementos`): tonos más profundos de la paleta
    (azul #2a4c9f, rojo #b3262e, comodín #ddb22a…) sin cambiar lo guardado; borde más fino y
    dorsal algo menor. Las muestras de color usan el mismo tono. Avisos en gris oscuro, no verde.
- **«Jugadores» fuera del menú (Darío, 9-dic-2026: los jugadores y minutos los lleva con otra
  app).** La pantalla y la ruta #/jugadores siguen (`ModuloJugadores`); volver a ponerla = su
  entrada en `MODULOS`. De su app de minutos falta saber cuál es y qué exporta (para importarla);
  XbotGo no tiene API pública (solo se importan sus vídeos).
- **Ajustes y cuenta de Google (Darío, 9-dic-2026: «la misma cuenta en todos los dispositivos»):**
  sección «Ajustes» abajo del menú (grupo `sistema`, ruta #/ajustes, `ui/ajustes/ModuloAjustes`):
  cuenta de Google, copia en archivo y memoria de la IA.
  - Sincronización sin servidor: Google Identity Services (token, ámbito `drive.appdata`) y la
    API REST de Drive en la carpeta privada de la app (`sincronizar/google.ts`): archivo
    `pizarra-datos.json` (instantánea) + `clip-<id>.mp4` / `clipmini-<id>.jpg` por clip. Se
    sincroniza al pulsar «Iniciar sesión / Sincronizar ahora» (el token dura 1 h y Google exige un
    gesto para su ventana). No viajan lo visto por la IA (`vision`) ni los clips de cada jugada
    (`videosJugada`): las jugadas sí.
  - Fusión pura (`core/sincronizar/fusion`): por registro gana el más reciente (`actualizado`, o
    `modificada`/`creado`); los borrados dejan marca (`ajustes` «sinc-borrados», `anotarBorrado`
    en cada función de borrar) y mandan si son posteriores; un partido borrado se lleva sus
    jugadas y análisis. Las fechas de cambio las pone Dexie con hooks (`creating`/`updating`) en
    partidos, eventos, análisis, carpetas, clips y ajustes, salvo mientras se aplica una
    sincronización (`marcarSincronizando`). Viajan los ajustes «memoria-_» y «descartadas-_».
  - **ID de cliente OAuth (creado por Darío el 9-dic-2026, con guía paso a paso):** proyecto
    «Pizarra Tactica» (`pizarra-tactica-517210`) en console.cloud.google.com, Google Drive API
    habilitada, pantalla de consentimiento externa (en modo prueba: solo entran los «usuarios de
    prueba» que él añada en «Público»), cliente «Aplicación web» con origen
    https://dariorolandmartinez.github.io. El ID está fijo en `ID_CLIENTE_APP`
    (`sincronizar/google.ts`; es público, no es un secreto; el secreto del cliente no se usa ni se
    guarda). `NEXT_PUBLIC_GOOGLE_CLIENT_ID` lo sustituye al compilar (vacío = vuelve el formulario
    de pegar el ID). Al entrar, Google avisa de «app no verificada» (normal; lo dice Ajustes).
    El e2e usa un Google de mentira (GIS falso + Drive en memoria con `page.route`) con dos
    dispositivos (crear, borrar y un clip con vídeo); con Google de verdad lo prueba Darío.
  - Copia en archivo: la misma instantánea en JSON (sin vídeos de clips); al cargar se fusiona.
- **Borrar para empezar de cero (Darío, 9-dic-2026):** tres puntitos (`ui/MenuPuntos`) con
  «Renombrar» (`ui/DialogoNombre`; en un partido cambia el rival) y «Borrar» en cada tarjeta de
  partido y en cada clip del partido; en Clips, papelera junto a descargar (y el menú de siempre), y «Borrar todos los partidos» / «Borrar todos los clips
  y carpetas» al final de cada lista, con confirmación (`borrarTodosLosPartidos`: partidos,
  jugadas, clips de jugada, lo visto y análisis; los clips de Clips se quedan;
  `borrarTodosLosClips`: clips y carpetas). Dejan marca de borrado, así que con la cuenta de
  Google se borran también en los otros dispositivos al sincronizar.
- **Una parte en varios vídeos (Darío, 13-dic-2026: «tengo dos archivos de la primera parte y
  uno de la segunda»):** al elegir el vídeo de una parte se pueden elegir varios a la vez; se
  ordenan por nombre (como los numera la cámara) y cuentan como uno seguido
  (`store/videosPartido`: `VideoParte = { trozos[], duracion }`, duraciones con Mediabunny;
  `core/partidos/trozos`: tiempo de la parte ↔ vídeo y segundo dentro de él). Las jugadas guardan
  el tiempo de la parte entera. Etiquetar enseña «La 1ª parte está en 2 vídeos» con un botón por
  vídeo, la barra cubre la parte entera y al acabar un vídeo sigue el siguiente. La IA mira los
  vídeos uno detrás de otro y une lo visto (`core/vision/unir`: tiempos sumados, giro de la
  cámara continuo, recortes con prefijo `parte.n`). Los clips de jugada salen del vídeo donde
  está la jugada (si el tramo cruza al otro vídeo, se corta en el borde: `tramoDeParte`).
- **Botonera encima del vídeo (Darío, 13-dic-2026):** en Etiquetar «Con vídeo», el botón
  «Marcar sobre el vídeo» abre dos columnas encima de la imagen (Mi equipo a la izquierda, Rival a
  la derecha, botones pequeños con fondo translúcido; se recuerda abierta en `localStorage`
  «botonera-video»). Botón de pantalla completa del marco (vídeo + botonera + controles abajo).
  Tocar el vídeo lo pausa o lo reanuda.
- **Tiros, córners y goles NO los detecta la IA** (se lo pregunta Darío): hace falta ver el balón
  (lo ve en ~1 de 16 imágenes) y la portería. Se marcan con la botonera; las cuentas por partes
  están probadas (`partidos.test.ts`, «un partido entero»). Plan propuesto: que la IA proponga
  «posibles córners/goles/tiros» aprendiendo de lo que él marca en partidos analizados con IA
  (lo visto + sus marcas = ejemplos; `vision` no viaja con Google, entrenar en el mismo PC) y él
  confirme ✓/×. Hace falta un partido suyo marcado entero para construirlo y medir aciertos.
- **Primer entrenamiento con un partido real (13-dic-2026, vs Maracena, F7, XbotGo):** 1ª parte
  en 2 archivos (IMG_6487 30:00 + IMG_6488 8:23) y 2ª en uno (38:12), 1280×720; su equipo =
  rayas rojas y blancas. Cámara baja en la banda, jugadores pequeños, gente delante y otros
  partidos al fondo. Marcó solo la 1ª parte (goles 3+1, córners 2+4, tiros 19). Los vídeos y
  las marcas NO se suben al repo (menores); se trabajó en el scratchpad con un extractor en
  Python (MediaPipe Lite0 + trozos, ~40 s por minuto de vídeo frente a ~9 min en el Chromium sin
  GPU) y el sonido (volumen, banda del silbato). Pistas: córner = jugadores juntos (dispersión
  −1,7 σ); gol = volumen alto + mucho movimiento antes + se separan después; tiro = volumen alto
  antes. Detector sencillo (medido en la misma 1ª parte, optimista): tiros 10/19 encontrados
  proponiendo 19 (47 % aciertan); córners 3/6 proponiendo 12; goles 2/4 proponiendo 8. Falta
  probarlo en la 2ª parte (que la marque) antes de meterlo en la app como «posibles …» con ✓/×.
  **2ª parte marcada (goles 4, córners 7, tiros 16) y examen cruzado** (aprende con una parte,
  se examina con la otra; regresión logística sobre los rasgos en 8 ventanas de −20 a +45 s):
  córners SÍ (proponiendo el doble encuentra 4/7 y 4/6; al azar <1), tiros flojo (6/16 y 11/19
  frente a 4,6 y 6,4 al azar), goles NO (0/4 en los dos sentidos). Lo que sirve para córners
  sale de lo que la app ya ve (personas por fotograma: pocos visibles y muy juntos, de −6 a
  +2 s): se puede meter sin el sonido. Siguiente paso acordado con Darío: meterlo en la app como
  «posibles córners» (y tiros/goles en pruebas) con ✓/× que lo entrenen partido a partido.
- **«Posibles córners y tiros» en la app (13-dic-2026, Darío: «lo que quieras hacemos para ir
  entrenándola»):** `core/vision/posibles` = 6 rasgos por fotograma de lo que la app ya guarda
  (personas, amontonadas en 12 % del ancho, dispersión, altura de los pies, balón arriba, giro
  entre fotogramas) × 8 ventanas de −20 a +45 s, normalizados en cada parte; regresión logística
  por tipo (córner, tiro, gol). `MODELO_INICIAL` (`modeloInicial.ts`) sale de su partido vs
  Maracena (generado fuera con los mismos rasgos; en la app da 5/6 y 5/7 córners en esas
  partes, examen cruzado ~4/13 córners y ~7/35 tiros). `proponer` saca por parte 0,34 córners y
  0,45 tiros por minuto (los goles no se proponen: 0/8), separados 20 s, sin los ya marcados ni
  descartados (±10 s). UI `ui/partidos/PosiblesJugadas` en «Analizar con IA» (pestaña Vídeo):
  «1ª 12:34 · ¿Córner?» con Ver (tramo del vídeo de la parte), Nuestro/Suyo (tiro: A puerta /
  Fuera / Suyo a puerta / Suyo fuera) = crea la jugada como marcada a mano, y «No es» =
  `anotarDescartada`. «Entrenar con tus marcas»: `entrenarTipo` con lo visto de todos los
  partidos del dispositivo (`todasLasVisiones`), solo partes con alguna marca de ese tipo;
  parte del modelo actual y no se aleja mucho (ancla); descartes ×3. Se guarda en `ajustes`
  «memoria-posibles» (viaja con Google y en el archivo de memoria, campo `posibles`). Darío
  avisa de que la grabación fue mala (cámara baja; la XbotGo se iba al balón del partido de
  atrás): el modelo inicial se irá corrigiendo con sus partidos nuevos.
- **Referencia: pitch-replay (Darío lo propuso, 15-dic-2026;
  https://github.com/Sujar-Henry/pitch-replay, MIT, Python):** convierte datos de tracking en
  una repetición 2D con estadísticas (posesión, pases aproximados, forma del equipo, control del
  espacio, línea defensiva, velocidades, mapas de calor) y trae un extractor opcional de vídeo de
  TV (calibración del campo a mano con ≥ 4 puntos por fotograma clave, RF-DETR + PyTorch,
  ByteTrack, colores CIELAB por jugador seguido, camino del balón limitado por velocidad, cortes
  de cámara por histograma y césped). No reconoce eventos (ni tiros ni córners) y pide plano
  general continuo. No sirve de base (escritorio + GPU; nosotros web gratis en tablet/móvil),
  pero se pueden copiar ideas (reescritas en TS, citando la licencia MIT): equipo por jugador
  seguido (votación) en vez de por fotograma, descartar imágenes que no son el campo, filtrar el
  balón por trayectoria, y a futuro una vista 2D/pizarra desde el vídeo con calibración manual
  si graba desde un punto fijo y alto.
- **Jugadas confirmadas de «posibles» (19-dic-2026):** llevan `Evento.propuesta = true` (para
  medir luego con su copia en archivo cuántas encontró la IA). Darío NO quiere un marcador de
  aciertos en la app: quiere que la IA proponga, decir él si cada una está bien y marcar él lo
  que falte. Orden recomendado: responder primero a las propuestas y después marcar con la
  botonera (si marca antes, las propuestas a ±10 s de sus marcas desaparecen).
- **Ideas de pitch-replay aplicadas (15-dic-2026; Darío: «una app muy muy completa e ir
  mejorándola año a año»; los análisis los hará en su PC con tarjeta gráfica):**
  `core/vision/seguimiento`: `seguirPersonas` (cada persona de un fotograma a la siguiente,
  compensando el giro de la cámara, ≤ 1,5 alturas, tamaño 0,6–1,6×, se pierde tras 1,2 s, no
  une camisetas a > 70 de distancia RGB), `equiposPorSeguimiento` (cada pista vota su equipo:
  ≥ 2 votos y > 50 %; los fotogramas sin color heredan el de su pista) y `fotogramasAjenos`
  (casi sin césped —`FotogramaVisto.cesped`, nuevo en `analizarVideo`— o < 35 % de nuestros
  equipos con ≥ 3 personas; mayoría en ±2 s): esas imágenes no cuentan para la posesión y el
  informe dice qué parte eran. Lo ya analizado se beneficia al reinterpretar (sin `cesped`, solo
  por equipos). Sin medir aún con su vídeo (el extractor de Python no guarda colores).
- **Fase A · app instalable y sin conexión (23-dic-2026, rama `pwa-sin-conexion`):** sin
  dependencias nuevas (no Serwist). `app/manifest.ts` (estático, rutas relativas al manifiesto:
  valen con y sin `/pizarra-tactica/`), iconos en `public/iconos/` y `app/icon.png` /
  `app/apple-icon.png` (dibujados en `scripts/icono.svg`, PNG con `node
scripts/generar-iconos.mjs`). `postbuild` → `scripts/generar-sw.mjs` escribe `out/sw.js` desde
  `scripts/sw-plantilla.js` con la lista de archivos de esa versión (≈ 52 archivos, 2,6 MB; fuera
  `mediapipe/`, mapas y 404) y una versión = huella de su contenido. El programa guarda todo al
  instalarse (la primera vez se activa solo), sirve desde lo guardado (navegaciones → su
  `index.html`, el resto ignorando `?…`) y guarda al usarlos los archivos de la IA de vídeo
  (`/mediapipe/*` y los modelos de storage.googleapis.com, caché «pizarra-ia-video» que no se
  borra al actualizar). Versión nueva: se queda esperando; `src/pwa/app.ts` (registro, busca
  versiones al volver a la app y cada hora, guarda la oferta de instalación de Chrome) y
  `ui/pwa/AvisosPwa` (arriba: «Hay una versión nueva» · Actualizar / Luego). «Actualizar» guarda
  antes lo pendiente (`guardarTodoYa` en `storage/autoguardado`) y solo entonces recarga; nunca
  se recarga sola. iPhone/iPad (`core/pwa/plataforma`): la app instalada no comparte datos con
  Safari → en Safari con datos, aviso de hacer copia antes de instalar; instalada y vacía, aviso
  de cargar la copia (se ven una vez, `localStorage` «aviso-ios-visto»). Ajustes → «Instalar la
  app» (botón de Chrome, pasos de iPhone y «Lista para usar sin conexión»). e2e
  `e2e/sinconexion.spec.ts` (proyecto «sin-conexion»): corta la red, recarga, crea ejercicio con
  el asistente, anima, exporta imagen y vídeo y vuelve a abrir; y versión nueva publicada en una
  copia de la web en su propio servidor (Playwright no intercepta la descarga de `sw.js`).
  Probado aquí con la ruta `/pizarra-tactica/`; en iPhone real lo comprueba Darío (no hay
  Safari en este entorno, solo simulación).
- **Fase B · sincronización más clara (23-dic-2026, rama `sincronizacion-clara`):** cada cambio
  hecho aquí que viaja con la cuenta apunta su hora en `localStorage` «sinc-ultimo-cambio»
  (`anotarCambioLocal` desde los hooks de Dexie de pizarras, partidos, eventos, análisis,
  carpetas, clips y los ajustes que viajan —`AJUSTES_SINCRONIZADOS` + «sinc-borrados»—; no las
  miniaturas, que se rehacen al abrir; nada mientras se aplica una sincronización; también al
  cargar una copia en archivo). `core/sincronizar/estado`: sin cuenta / pendiente (último
  cambio > inicio de la última sincronización buena) / al día. `sincronizar/estado.ts`: estado
  común (zustand `useSinc`) y `sincronizarAhora` (sin red avisa y no lo intenta; la última
  sincronización guarda la hora de INICIO, así lo cambiado durante ella sigue pendiente).
  `ui/sinc/EstadoSinc`: bloque al pie del menú lateral, chip en la barra del móvil («Sin
  subir / Subido / Sin cuenta» + nube) y bloque en el menú ⋯ del editor. Ajustes usa el mismo
  estado. Sigue siendo a mano: Google exige un gesto para su ventana de permiso.
- **Fase C · plantillas y compartir (23-dic-2026, rama `plantillas-compartir`):**
  `core/model/plantillas`: `Plantilla` = { id, nombre, tipo «sistema» | «jugada», creada,
  actualizado, datos: Pizarra }. Sistema = colocación del paso actual (posiciones de
  `estadoDePaso`, sin pasos, flechas, zonas, textos ni dibujos); `recetaSistema` la añade con
  ids nuevos en una sola acción (se deshace entera), escalando si el campo mide distinto.
  Jugada = ejercicio entero; `ejercicioDesdeJugada` crea uno nuevo. Dexie **v8** añade solo la
  tabla `plantillas` («id, tipo, actualizado»), sellada y apuntada como cambio para Google, y
  viaja en la instantánea (`instantaneaLocal`/`aplicarInstantanea`, borrados incluidos). Archivo
  de ejercicio suelto `.pizarra` = JSON { tipo «pizarra-tactica-ejercicio», version 1, creado,
  ejercicio } (`archivoDeEjercicio` / `leerArchivoEjercicio`, que acepta también la pizarra a
  secas y devuelve SIEMPRE id nuevo); `importarEjercicio` le pone «(importado)» si el nombre ya
  existe (`nombreSinChocar`) y genera su miniatura (`render/miniatura.crearMiniatura`, la misma
  del editor). UI: menú ⋯ del editor «Añadir un sistema…», «Guardar como plantilla…» (Sistema
  / Jugada) y «Exportar a archivo (para otro entrenador)» (`ui/editor/DialogosPlantilla`,
  `ui/archivoEjercicio`: en táctil, Compartir; si no, descarga); Mis ejercicios: botón
  «Importar», «Exportar a archivo» en el menú de cada tarjeta y pestaña «Plantillas»
  (`ui/biblioteca/Plantillas`: miniatura, Crear ejercicio, Renombrar, Borrar). Las pestañas se
  deslizan dentro de su fila en el móvil. e2e `e2e/plantillas.spec.ts` (proyecto «plantillas»):
  plantillas, exportar/importar sin pisar, y **migración**: una base v7 con ejercicio, partido,
  jugada, carpeta y clip con vídeo se abre con la app nueva y todo sigue (versión 80 con
  `plantillas`).
- **Fase D · sesiones de entrenamiento (23-dic-2026, rama `sesiones-entrenamiento`):** sección
  «Sesiones» en el menú (segunda, `ModuloSuite` «sesiones», rutas `#/sesiones` y
  `#/sesiones/<id>`). `core/sesiones/sesion`: `Sesion` = { id, titulo, fecha (medianoche
  local), equipo (texto libre), objetivo, jugadores, notas, ejercicios[{ ejercicioId, minutos,
  material, reglas, consignas }], creada, actualizado }. Al añadir un ejercicio se rellena su
  material contando su dibujo (`conteoDeEjercicio`: petos por color de la paleta y material por
  tipo; 15 min por defecto); el material de la sesión es el **máximo** de cada cosa entre los
  ejercicios (`conteoNecesario`, lo de uno sirve para el siguiente), no la suma. Reordenar con
  ↑ ↓, quitar, tiempo total. Un ejercicio borrado de la pizarra sale como «(ejercicio
  borrado)». Dexie **v9** añade solo `sesiones` («id, fecha, actualizado»), sellada, apuntada
  como cambio y en la instantánea de Google/archivo (con borrados). Guardado 500 ms después de
  cada cambio, al ocultar la página y antes de «Actualizar» (`registrarGuardador` en
  `storage/autoguardado`). **PDF sin librerías** (`core/pdf/pdf`: A4, Helvetica/Helvetica-Bold
  estándar en WinAnsi —acentos, ñ, ¿¡«»—, anchos de letra para partir líneas, JPEG con
  DCTDecode, tabla xref) y maquetación en `core/sesiones/pdfSesion` (cabecera con fecha larga,
  equipo, jugadores, nº de ejercicios y tiempo, objetivo, material y notas; cada ejercicio con
  su título, minutos, dibujo del paso 1 —máx. 205 pt de alto, caben dos por página—,
  descripción, material, reglas y consignas; pie «Página n de N»). `ui/sesiones/pdf`: dibujo con
  `exportarImagen` (1400 px, fondo blanco → JPEG) y en táctil Compartir (WhatsApp), si no
  descarga `sesion-<título>.pdf`. Comprobado con un lector de PDF real (poppler) en este
  entorno. e2e `e2e/sesiones.spec.ts` (proyecto «sesiones») y la migración de
  `plantillas.spec.ts` ahora prueba bases v7 y v8 → versión 90 con `sesiones`.
- **Fase E · animación más real (23-dic-2026, rama `animacion-real`):** sin cambiar la base de
  datos ni `schemaVersion` (campos opcionales dentro del ejercicio). `PosicionPaso` puede llevar
  `curva` (cuánto se aparta el punto medio de la carrera de la recta, en m: va pegada a la
  carrera y sigue a sus extremos; se escala al cambiar el campo), `retardo` (s que espera antes
  de moverse) y `duracion` (s que tarda; por defecto la del paso). `core/geometry/carrera`:
  Bézier cuadrática con control = medio + 2·curva, asa en el punto medio, curva por defecto =
  ¼ de la distancia hacia un lado. Motor: cada elemento interpola con su retardo y duración
  (`tiempoDeCarrera`) y la transición dura `duracionTransicion` = máx(duración del paso, retardo
  - duración de cada uno): **si alguien sale tarde o tarda más, el paso se alarga, no se le hace
    correr más**. Sin esos campos todo es idéntico a antes (prueba en `engine/carrera.test.ts`).
    El giro sigue interpolándose igual (no mira hacia donde corre). `moverEnPaso` conserva la
    carrera al mover la llegada; `cambiarCarrera(id, paso, {curva, retardo, duracion})` (null =
    quitar). Editor: al seleccionar en el paso k (≥ 2) algo que se mueve en ese paso, asa naranja
    en medio del recorrido (`AsaCarrera`, nombre Konva «asa-carrera») para curvarlo, recorrido
    dibujado curvo, y en el panel la fila «Carrera»: Curvar/Enderezar, «Sale» (al empezar, +0,25
    s…, hasta 5 s) y «Tarda» (0,25–6 s; volver a la del paso la quita). La barra de pasos dice
    «(hasta 2,25 s)» en tablet/PC si el paso dura más. Pantalla, vídeo e imagen usan el mismo
    motor. e2e `e2e/animacion.spec.ts` (proyectos «animacion-portatil» y «animacion-movil»).
- **Fase F · modo presentación (23-dic-2026, rama `modo-presentacion`):** sin cambios en los
  datos. `core/engine/presentacion` (puro, con pruebas): estado { paso, movimiento: { desde,
  hasta, inicioMs, velocidad } | null } sobre la misma línea de tiempo que la reproducción y el
  vídeo; `siguiente` anima la transición hasta el paso siguiente y se queda quieto (si algo se
  mueve, lo termina ya); `anterior` salta al paso anterior sin animar hacia atrás; `repetir`
  vuelve a mover hasta el paso que se ve; `todoSeguido` hasta el último (con las esperas
  entre pasos; desde el último, vuelve a empezar); `conVelocidad` cambia la velocidad sin
  saltos. Velocidades Normal / Lenta (½) / Muy lenta (¼), la última elegida se recuerda en
  `localStorage` «presentacion-velocidad». UI `ui/presentacion/Presentacion`: capa fija a
  pantalla completa (`requestFullscreen`; si no hay, p. ej. iPhone, ocupa la ventana), lienzo
  propio con `pintarPizarra` + `estadoAnimado` (lo mismo que el vídeo, Fase E incluida),
  orientación según el ejercicio y la pantalla, Wake Lock. Tocar el tercio izquierdo vuelve y
  el resto avanza; controles abajo (anterior, «Paso n de N», siguiente, repetir, todo seguido,
  velocidad) y arriba (nombre, ✕) que se esconden a los 3 s (y el cursor); aviso «Toca a la
  derecha…» hasta la primera acción. Teclado: → ↓ Espacio AvPág Intro avanzan (mandos de
  diapositivas), ← ↑ RePág Retroceso vuelven, Inicio, R, P, V, Esc; ninguna tecla llega al
  editor de debajo. Atrás del móvil: `history.pushState` al abrir y `popstate` cierra (sin
  salir del ejercicio). Se abre con «Presentar» (barra del editor en tablet/PC, menú ⋯ en el
  móvil) y desde el menú de cada tarjeta de Mis ejercicios. Para pruebas, la capa lleva
  `data-paso` (1…N) y `data-moviendo` (si/no). e2e `e2e/presentacion.spec.ts` (proyectos
  «presentacion-portatil» y «presentacion-movil»). Idea pendiente: presentar una sesión entera.
- **Presentar una sesión entera (23-dic-2026, rama `presentar-sesiones`; Darío lo eligió tras
  el plan A–F):** `core/engine/diapositivas` (puro, con pruebas): varias pantallas seguidas,
  cada una un campo (su ejercicio) o de texto (null); `avanzar` recorre los pasos del campo y al
  acabar pasa a la pantalla siguiente; `retroceder` hace el camino al revés (de una ficha al
  último paso del ejercicio anterior); `irA`, y repetir / todo seguido / velocidad solo en un
  campo. `ui/presentacion/Presentacion` pasa a ser `Presentador` (pantallas + título) y
  `Presentacion` = un ejercicio suelto (una pantalla de campo, igual que en la Fase F).
  Indicador «Ejercicio 2 de 5 · Paso 1 de 3» (en un ejercicio suelto, «Paso 1 de 3»); las
  pantallas de texto se pueden desplazar con el dedo. `ui/presentacion/pantallasSesion`:
  portada (título, fecha larga, equipo, jugadores, objetivo, lista con minutos y total) y, por
  ejercicio, ficha con letra grande (Ejercicio n de N · minutos, nombre, descripción, material,
  reglas, consignas) y su campo; un ejercicio borrado sale solo con su ficha. Botón «Presentar»
  en la página de la sesión y en el menú de cada sesión de la lista. Para pruebas:
  `data-pantalla`, `portada-sesion`, `ficha-ejercicio`, `pantalla-texto`. e2e en
  `e2e/presentacion.spec.ts` (portátil y móvil).
- **Capas tácticas automáticas (23-dic-2026, rama `capas-tacticas`; Darío las eligió):**
  `core/tacticas/capas` (puro, con pruebas): equipos = colores con ≥ 3 jugadores (porteros y
  comodines sueltos no forman bloque); **bloque** = envolvente convexa con ancho (a lo ancho del
  campo) y largo (de la primera a la última línea); **último defensor** = x del jugador más
  cercano a la portería que defiende (con dos equipos, el de media x mayor defiende x = largo y
  el otro x = 0; uno solo, la más cercana; en espacio libre no se pinta); **carriles** = 5 por
  los bordes del área grande y la pequeña (espacio libre: quintos); **espacios** = Voronoi
  propio (recorte de semiplanos, sin d3-delaunay) recortado al campo. `Pizarra.capas?` = {
  bloque, ultimoDefensor, carriles, espacios } (opcional, sin cambio de base de datos;
  `normalizar` solo deja las verdaderas; `alternarCapa` se deshace). Se calculan con las
  posiciones de cada momento (`calcularCapas(doc, posiciones)`), así se mueven con la animación.
  Pintado en `render/capas` (espacios, carriles, bloque y línea debajo de zonas/flechas/fichas;
  etiquetas «Ancho 22 m · Largo 16 m» y «Último defensor» encima, derechas, dentro del campo y
  en el lado con menos jugadores cerca) desde `pintarContenido` → reproducción, presentación,
  vídeo, imagen y PDF; en el editor, Shape «capas-tacticas» en la capa del campo y otra capa
  para las etiquetas. Paleta: categoría «Capas» con cuatro interruptores (botones de 88 px).
  e2e `e2e/capas.spec.ts` (portátil y móvil).
- **Darío (23-dic-2026): «el objetivo real de la app» es que la IA analice partidos; quiere que
  trabaje a fondo en ella «viendo partidos de YouTube o donde sea».** Desde este entorno YouTube
  no es accesible (red limitada) y sus condiciones no permiten descargar vídeos: se usarán
  colecciones públicas de investigación con etiquetas y sus propios partidos. Siguiente fase
  tras las capas.
- **IA del balón (23-dic-2026, rama `ia-futbol`; Darío: «trabaja realmente en la IA a fondo… ese
  es el objetivo real de la app»):** el «sports ball» de MediaPipe casi nunca veía el balón con su
  cámara (5–10 px) y en ~la mitad de las imágenes marcaba otra cosa (sobre todo la marca blanca
  fija del césped junto a la cámara). Detector propio en `core/vision/balon` (puro, con pruebas):
  - `candidatos.ts`: canal mínimo, diferencia de gaussianas σ 1,6 − 4,0 a resolución entera
    (balón pequeño) y a media resolución (grande), máximos en 9 × 9 > 22, dentro del césped
    (bloques de 8 × 8 con ≥ 50 % verde, cerrados con 5 × 5), sin repetir, como mucho 150. La
    imagen se pasa antes a 1280 px de ancho.
  - `red.ts`: trozo de 24 × 24 a su escala (media de bloques, canales azul-verde-rojo) → 3
    convoluciones (12/24/24) + 2 densas (32/1), ~15 000 números en `pesos.ts` (80 KB, chunk
    aparte que solo se carga al analizar). `detectar.ts`: el más seguro si pasa de 0,8.
  - Entrenada fuera de la app con `herramientas/ia-balon` (Python + JAX en CPU; en el repo solo
    el código, nunca vídeos, recortes ni marcas): balones de las imágenes públicas Roboflow
    «Football Player Detection» (CC BY 4.0, vía Hugging Face) + 4 «rondas de enseñanza» con
    trozos de su partido revisados a mano (93 balones, ~780 trampas). Candidatos y trozos son
    idénticos en Python y en TS (pruebas con una imagen inventada; en 40 imágenes reales, mismos
    candidatos y mismo balón). YouTube no se usa: no es accesible desde este entorno y sus
    condiciones no permiten descargar.
  - Medido en su partido vs Maracena con momentos que no se usaron para entrenar: con el balón a
    la vista lo encuentra en 10 de 13; en el examen cruzado por rondas, de lo que marca acierta el
    76 % y encuentra el 81 %; marca balón en ~39 % de las imágenes (en el resto no se ve o no está
    segura). Fallos típicos: la marca blanca del césped, botas blancas, cosas tras la valla.
    Seguir el balón en el tiempo no mejoró el examen (se probó; queda para más adelante).
  - `vision/buscadorBalon` + `vision/balon.worker`: en «Analizar con IA» el balón se busca en un
    Web Worker a la vez que MediaPipe mira a las personas (MediaPipe ya solo busca «person»); como
    mucho 2 imágenes esperando; si no hay worker, en el hilo principal. El service worker no
    sirve los «worker» (destino `worker`): Turbopack pasa su configuración tras `#params=` y,
    servido desde la caché, el hilo no arrancaba («Missing worker bootstrap config»); sin
    conexión el hilo falla y el balón se busca en el hilo principal. Aquí (CPU lenta) ~0,5 s
    por imagen; en su PC bastante menos.
  - «Ver lo que ha visto la IA · 1ª/2ª» (`ui/partidos/VerLoVisto`, en Analizar con IA, con el
    vídeo de esa parte elegido): vídeo a pantalla completa con círculo amarillo en el balón y
    recuadros en las personas con el color de camiseta leído; imagen anterior/siguiente de la IA,
    «Siguiente con balón», ±5 s, ocultar jugadores; ← → y Espacio; Esc cierra. Test ids
    `ver-ia`, `ver-lo-visto`, `lo-visto-estado`.
  - `MODELO_INICIAL` de «posibles» rehecho con el balón nuevo (examen cruzado entre partes:
    córners 7/13, antes 4/13; tiros 7/35, igual; goles 0). Un modelo que Darío haya entrenado en
    su dispositivo («memoria-posibles») se respeta; lo analizado antes conserva el balón antiguo
    hasta que se reanalice la parte.
  - Siguiente: más rondas de enseñanza con partidos nuevos (mejor con cámara alta), seguir el
    balón en el tiempo y, con el balón, pases, tiros y salidas de balón.
- **Flechas pegadas a jugadores (24-dic-2026, rama `flechas-ancladas`; Darío: «sigue con el
  resto»; una de las seis apuestas: dibujos anclados por id):** `Flecha.desdeId`/`hastaId`
  (opcionales, sin cambio de base de datos; `normalizar` los conserva). `core/geometry/anclaje`
  (puro, con pruebas): solo jugadores (porteros incluidos) y balón (`esAnclable`, radio 1,6 m /
  0,75 m × `factorTamano` × escala, como `render/pintores`); `resolverFlecha` pone cada extremo
  pegado en el centro del elemento en ese momento, lo saca al borde de la ficha (si las fichas no
  se tocan) y mueve la curva con el segmento (gira y se estira); sin el elemento, se queda como
  estaba. Se aplica en `estadoDePaso` y `estadoAnimado` → editor, reproducción, vídeo, imagen,
  presentación, miniatura y PDF lo heredan. Al dibujar una flecha que empieza o acaba sobre un
  jugador/balón (holgura 10 px) se pega y sale de su centro (`anclaEn`, `candidatosAncla`);
  `desde`/`hasta` guardan el centro al pegarla. Asas: `cambiosAlEditar` (el extremo que no se
  mueve sigue pegado; el que se mueve se pega a lo que haya debajo o queda suelto). Panel:
  «Pegada a jugadores: soltar» (icono de cadena rota, `soltarFlecha` la deja como se ve). Una
  flecha pegada no se arrastra entera. Al borrar el jugador se suelta; al duplicarla, la copia
  va suelta. Las flechas siguen siendo de su paso (dibujada en el paso 1, solo se ve en el 1).
  Pendiente: con la flecha seleccionada, su asa del extremo tapa un poco al jugador (Esc o tocar
  el césped para moverlo); durante el arrastre del jugador la flecha se actualiza al soltarlo.
  e2e `e2e/flechas.spec.ts` (proyectos «flechas-portatil» y «flechas-movil»).
- **Cámaras de Darío:** XbotGo Chameleon (soporte que gira el móvil siguiendo la jugada) y más
  adelante una Falcon, en campo de F7. Con cámara que se mueve, las posiciones exactas en el campo
  son mucho más difíciles: priorizar etiquetado manual/en directo y visión artificial como ayuda.
  Dispositivos: PC de torre, portátil, tablet y móvil (el procesado automático, solo en PC/portátil).
- En móvil (< 640 px) «Imagen» y «Vídeo» de la barra del editor van dentro de un botón «Exportar».
- `@playwright/test` fijado en 1.63.0 para coincidir con el Chromium preinstalado del entorno de
  Claude Code en la nube. En otra máquina: `npx playwright install chromium`.

## Repositorio y despliegue

- Repositorio: https://github.com/dariorolandmartinez/pizarra-tactica (público, requisito de
  GitHub Pages gratis). Todo el trabajo se sube aquí: es la copia permanente.
- Web: https://dariorolandmartinez.github.io/pizarra-tactica/ · prototipo de la Fase 0 en
  https://dariorolandmartinez.github.io/pizarra-tactica/prototipo/
- `main` = `fase-4-suite` + Fase A (`pwa-sin-conexion`) + Fase B (`sincronizacion-clara`) +
  Fase C (`plantillas-compartir`) + Fase D (`sesiones-entrenamiento`) + Fase E
  (`animacion-real`) + Fase F (`modo-presentacion`) + presentar sesiones
  (`presentar-sesiones`) + capas tácticas (`capas-tacticas`) + IA del balón (`ia-futbol`),
  publicadas con permiso de Darío
  el 23-dic-2026. Antes:
  todo hasta el asistente (9-dic-2026, 6eac5ed, etiqueta local `v0.3`: el proxy de este entorno
  no deja subir etiquetas).
- Pages con origen «GitHub Actions». El entorno `github-pages` permite desplegar desde `main` y
  `fase-*` (la rama de la fase en revisión publica en la misma URL hasta que se fusiona en `main`).

## Comandos

```
npm run dev          # desarrollo
npm run build        # exportación estática en out/
npm run servir       # sirve out/ en http://localhost:3000 y en la IP de la red local
npm run verificar    # formato + lint + tipos + tests unitarios
npm run e2e          # humo Playwright (compila y sirve out/ automáticamente)
```

## Estado de las fases

Orden cambiado a petición de Darío (8-dic-2026): primero la pizarra editable, después la PWA.

| Fase | Contenido                                                                                                                                              | Estado                                                                                                                                                                                                                                                                                                                                                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Prototipo de riesgos                                                                                                                                   | Implementada (`fase-0-prototipo`, sigue en `/prototipo`). **Sin probar en la tablet**: Darío prefirió pasar a la pizarra editable; los criterios de vídeo se comprobarán más adelante                                                                                                                                                                                     |
| 1    | **Pizarra editable** (nueva)                                                                                                                           | Implementada (`fase-1-pizarra-editable`). A Darío le gusta el diseño y pidió seguir con biblioteca y animación (criterios sin confirmar uno a uno)                                                                                                                                                                                                                        |
| 2    | **Biblioteca y animación por pasos** (nueva)                                                                                                           | **Implementada en `fase-2-biblioteca-animacion`, pendiente de validación de Darío**: «Mis ejercicios» (entrenamientos y tácticas con nombre y descripción), pasos con movimiento, perfil del jugador, reproducir y vídeo MP4. Recoge partes de las antiguas fases 4, 7, 8 y 9                                                                                             |
| 3    | **Asistente gratuito** (nuevo; sustituye a la antigua fase de IA de pago)                                                                              | **Implementado en `fase-3-asistente`, pendiente de validación de Darío**: frase escrita o dictada y botones que colocan salida de balón, presión, ataque contra defensa, partido, rondo, posesión y modo libre (grupos de jugadores y material en círculo, sueltos, en fila…), con sistemas y presión a pares                                                             |
| 4    | **Suite táctica: menú, clips, partidos e IA que mira el vídeo** (guion de la Suite)                                                                    | **Implementado en `fase-4-suite`, pendiente de validación de Darío**: menú lateral con la pizarra dentro; Clips (recortar, dibujar, carpetas, descargar con dibujos); Partidos (botonera con vídeo o en directo, «Analizar con IA» que mira el vídeo, estadísticas, preguntas, patrones, informe, buscador con resumen de grupo, etiquetas, clips por jugada) y Jugadores |
| 5    | **Fase A · instalable y sin conexión** (antigua 1)                                                                                                     | **Publicada y confirmada por Darío (23-dic-2026)**: manifiesto, iconos, programa que la guarda en el dispositivo, aviso de versión nueva, avisos de iPhone y prueba sin red                                                                                                                                                                                               |
| 5b   | **Fase B · sincronización más clara**                                                                                                                  | **Publicada y confirmada por Darío (23-dic-2026)**                                                                                                                                                                                                                                                                                                                        |
| 6    | **Fase C · plantillas y compartir** (antigua 6)                                                                                                        | **Publicada y confirmada por Darío (23-dic-2026)**                                                                                                                                                                                                                                                                                                                        |
| 6b   | **Fase D · sesiones de entrenamiento**                                                                                                                 | **Publicada y confirmada por Darío (23-dic-2026)**                                                                                                                                                                                                                                                                                                                        |
| 6c   | **Fase E · animación más real**                                                                                                                        | **Publicada y confirmada por Darío (23-dic-2026)**                                                                                                                                                                                                                                                                                                                        |
| 6d   | **Fase F · modo presentación**                                                                                                                         | **Publicada y confirmada por Darío (23-dic-2026)**                                                                                                                                                                                                                                                                                                                        |
| 6e   | **Presentar una sesión entera**                                                                                                                        | **Publicada y confirmada por Darío (23-dic-2026)**                                                                                                                                                                                                                                                                                                                        |
| 6f   | **Capas tácticas automáticas**                                                                                                                         | **Publicada (23-dic-2026), pendiente de que Darío la pruebe**                                                                                                                                                                                                                                                                                                             |
| 6g   | **IA del balón**                                                                                                                                       | **Publicada (23-dic-2026), pendiente de que Darío la pruebe**                                                                                                                                                                                                                                                                                                             |
| 6h   | **Flechas pegadas a jugadores**                                                                                                                        | **Hecha en `flechas-ancladas` (24-dic-2026), pendiente de publicar**                                                                                                                                                                                                                                                                                                      |
| 7    | Resto de campo, vistas y fichas (antiguas 2 y 3: perspectiva, carriles, lazo, menú radial)                                                             | Pendiente                                                                                                                                                                                                                                                                                                                                                                 |
| 8    | Telestración avanzada (antigua 5: anclaje a jugadores, dibujo inteligente, zonas)                                                                      | Pendiente                                                                                                                                                                                                                                                                                                                                                                 |
| 9    | Polígonos dinámicos y capas tácticas (antigua 6)                                                                                                       | Pendiente                                                                                                                                                                                                                                                                                                                                                                 |
| 10   | Control fino de la animación (resto de la antigua 8: trayectorias curvas, retardo por jugador, pausas con texto, velocidad, bucle, grabar arrastrando) | Pendiente                                                                                                                                                                                                                                                                                                                                                                 |
| 11   | Vídeo avanzado (resto de la antigua 9: textos y pausas incrustados, codificar en Worker, cancelar)                                                     | Pendiente                                                                                                                                                                                                                                                                                                                                                                 |
| 12   | Pulido y modo presentación                                                                                                                             | Pendiente el pulido; el modo presentación ya está (Fase F)                                                                                                                                                                                                                                                                                                                |

### Plan de Darío (23-dic-2026): fases A–F, una cada vez

A sin conexión e instalable · B sincronización más clara («Cambios sin subir», fecha de la
última, botón en cualquier sección) · C plantillas y ejercicio suelto en archivo (al importar
nunca sobrescribir) · D sesiones de entrenamiento (ejercicios con minutos, material, reglas y
consignas; reordenar; tiempo total; PDF) · E animación más real (carreras curvas, retardo y
duración por jugador; lo antiguo igual) · F modo presentación (pantalla completa, paso a paso,
lento). **No hacer ahora más IA de vídeo** (espera partidos con la cámara alta y centrada). En
cada fase: decir qué y dudas, hacerlo, `npm run verificar` + `npm run e2e`, capturas en móvil,
tablet y PC, actualizar este archivo, pasos para probar y PARAR hasta que confirme.
**Plan A–F completo y confirmado por Darío el 23-dic-2026.** Después eligió «presentar
sesiones» (hecho y confirmado, ver abajo). Otras ideas apuntadas: fases pendientes 7–12; IA de vídeo cuando
grabe con la cámara alta y centrada. **23-dic-2026: Darío pide trabajar la IA a fondo** («ese es el
objetivo real de la app»): ver «IA del balón».

### Fase A · criterios de aceptación (confirmados por Darío el 23-dic-2026: «Funciona bien»)

- [x] Desde Chrome (Android/PC) puedo instalarla y se abre a pantalla completa con su icono.
- [x] Tras abrirla una vez con internet, sin conexión abre, veo y edito ejercicios, uso el asistente, animo y exporto imagen y vídeo.
- [x] Lo pesado de la IA de vídeo no se descarga al instalarla (solo al analizar).
- [x] Cuando hay versión nueva sale «Hay una versión nueva» con «Actualizar»; no se recarga sola mientras edito y al actualizar no pierdo nada.
- [x] En iPhone se instala con «Añadir a pantalla de inicio» y la app me avisa de hacer copia antes (y de cargarla en la instalada).

### Fase B · criterios de aceptación (confirmados por Darío el 23-dic-2026: «Funciona bien»)

- [x] En el menú (en el móvil, arriba a la derecha) veo si tengo «Cambios sin subir» o «Todo subido» y cuándo fue la última sincronización.
- [x] Desde cualquier sección, y desde el menú ⋯ del editor de un ejercicio, sincronizo con un botón sin ir a Ajustes.
- [x] Si nunca he conectado la cuenta, pone «Sin cuenta de Google» y el botón me deja conectarla.
- [x] Sin internet, al pulsar me dice que no hay conexión y los cambios siguen marcados como pendientes.

### Fase C · criterios de aceptación (confirmados por Darío el 23-dic-2026: «Funciona bien»)

- [x] En un ejercicio, menú ⋯ → «Guardar como plantilla» guarda un sistema (la colocación) o la jugada entera.
- [x] En otro ejercicio, menú ⋯ → «Añadir un sistema» lo coloca de una vez (y «Deshacer» lo quita entero).
- [x] En Mis ejercicios → Plantillas veo mis plantillas, creo un ejercicio desde una, las renombro y las borro.
- [x] «Exportar a archivo» (menú de la tarjeta o del editor) me deja mandar el ejercicio por WhatsApp o guardarlo.
- [x] «Importar» con ese archivo lo añade como ejercicio nuevo, sin tocar el mío aunque se llame igual.
- [x] Mis ejercicios, partidos y clips de antes siguen ahí.

### Fase D · criterios de aceptación (confirmados por Darío el 23-dic-2026: «Funciona bien»)

- [x] En el menú hay «Sesiones»; creo una sesión con título, fecha, equipo, objetivo y número de jugadores.
- [x] Añado ejercicios de mi pizarra y a cada uno le pongo minutos, material, reglas y consignas (el material sale ya rellenado de su dibujo).
- [x] Los reordeno con ↑ ↓, los quito, y veo el tiempo total y el material necesario de toda la sesión.
- [x] «PDF» me da un PDF limpio con el dibujo de cada ejercicio que puedo imprimir o mandar por WhatsApp.
- [x] Al cerrar y volver, la sesión sigue igual (y con la cuenta de Google pasa a mis otros aparatos).
- [x] Mis ejercicios, plantillas, partidos y clips de antes siguen ahí.

### Fase E · criterios de aceptación (confirmados por Darío el 23-dic-2026: «Funciona bien»)

- [x] En un paso, toco un jugador que se mueve y arrastro el punto naranja de su recorrido: la carrera se curva (y «Enderezar» la deja recta).
- [x] En la fila «Carrera» del panel, «Sale» hace que espere antes de arrancar y «Tarda» que corra más rápido o más lento que los demás.
- [x] Al reproducir y en el vídeo, cada uno sigue su curva y su tiempo; el paso dura hasta que llega el último.
- [x] Lo mismo vale para el balón (puede salir después del desmarque).
- [x] Mis ejercicios de antes se mueven exactamente igual que antes.

### Fase F · criterios de aceptación (confirmados por Darío el 23-dic-2026: «Funciona bien»)

- [x] «Presentar» (en la barra del ejercicio o en su menú ⋯, y en el menú de cada tarjeta de Mis ejercicios) abre el campo a pantalla completa, sin botones a la vista.
- [x] Tocando a la derecha (o con →, Espacio o un mando de diapositivas) se mueve hasta el paso siguiente y se queda quieto; a la izquierda (o ←) vuelve al anterior.
- [x] Al tocar la pantalla o mover el ratón aparecen los controles: anterior, paso n de N, siguiente, repetir, todo seguido y velocidad (Normal, Lenta, Muy lenta); se esconden solos.
- [x] Con «Lenta» o «Muy lenta» el movimiento va más despacio (y la app recuerda la que elegí).
- [x] La pantalla no se apaga mientras presento; ✕, Esc o el botón atrás del móvil me devuelven donde estaba.

### Presentar una sesión · criterios de aceptación (confirmados por Darío el 23-dic-2026: «Funciona bien»)

- [x] En una sesión (y en el menú de cada sesión de la lista) «Presentar» abre la portada: título, fecha, equipo, jugadores, objetivo, ejercicios con sus minutos y el total.
- [x] Al avanzar sale la ficha de cada ejercicio con letra grande (minutos, descripción, material, reglas y consignas) y después su campo paso a paso.
- [x] Al terminar los pasos de un ejercicio, el siguiente toque pasa a la ficha del siguiente; al volver se recorre al revés.
- [x] Arriba veo «Ejercicio 2 de 5 · Paso 1 de 3»; velocidad, repetir y todo seguido funcionan como al presentar un ejercicio.
- [x] Presentar un ejercicio suelto sigue igual que antes.

### Capas tácticas · criterios de aceptación (los comprueba Darío)

- [ ] En un ejercicio, la categoría «Capas» de la paleta tiene Bloque, Último defensor, Carriles y Espacios, y cada uno se enciende y se apaga (y se deshace).
- [ ] «Bloque» dibuja la forma de cada equipo con «Ancho … m · Largo … m»; «Último defensor», la línea a la altura del más retrasado de cada equipo.
- [ ] «Carriles» marca los 5 carriles y «Espacios» el trozo de campo de cada jugador en el color de su equipo.
- [ ] Al mover jugadores, reproducir o presentar, las capas se mueven solas; salen también en la imagen, el vídeo y el PDF.
- [ ] Mis ejercicios de antes se ven igual (sin capas hasta que las encienda).

### IA del balón · criterios de aceptación (los comprueba Darío)

- [ ] En un partido, «Analizar con IA» con el vídeo de una parte termina como antes y el informe dice en qué % de imágenes vio el balón.
- [ ] «Ver lo que ha visto la IA» abre el vídeo con un círculo amarillo donde cree que está el balón y recuadros en los jugadores; voy imagen a imagen y salto a la siguiente con balón.
- [ ] La mayoría de las veces que pone el círculo, está en el balón (no en la marca blanca del césped ni en las botas).
- [ ] La posesión, las pérdidas y las recuperaciones de la IA se parecen más a lo que pasó que antes.
- [ ] Mis partidos, jugadas, clips y lo que le enseñé a la IA siguen ahí.

### Flechas pegadas a jugadores · criterios de aceptación (los comprueba Darío)

- [ ] Dibujo un pase que empieza en un jugador y acaba en otro: la flecha sale del borde de cada ficha.
- [ ] Muevo cualquiera de los dos y la flecha le sigue (también curvada).
- [ ] En el panel de la flecha, la cadena rota la suelta y se queda donde está.
- [ ] Al reproducir, en el vídeo, la imagen y al presentar, la flecha va pegada a los jugadores.
- [ ] Mis ejercicios de antes se ven igual (sus flechas siguen sueltas).

### Fase 4 · criterios de aceptación (los comprueba Darío)

- [ ] Al abrir la web veo el menú lateral (en el móvil, con el botón ☰) con la Pizarra táctica y las demás secciones.
- [ ] La pizarra funciona igual que antes y el editor de un ejercicio sigue a pantalla completa.
- [ ] Partidos y estadísticas, Clips y patrones y Jugadores muestran lo que tendrán; en Clips ya puedo abrir un vídeo o una imagen y dibujar encima.
- [ ] En el visor marco «Inicio» y «Fin», dibujo y «Guardar clip» lo guarda en la app con nombre y carpeta (puedo crear la carpeta ahí mismo).
- [ ] Los dibujos se quedan en su momento del vídeo: al reproducir el clip se para ahí y los enseña.
- [ ] En «Clips y patrones» veo mis carpetas y clips; puedo abrir, descargar, renombrar, mover y borrar.
- [ ] Al descargar un clip con dibujos, el vídeo se para en cada dibujo y lo muestra.
- [ ] Creo un partido con rival, colores, 7 inicial y suplentes; etiqueto con la botonera viendo el vídeo de cada parte o en directo con el cronómetro, y pongo zona y dorsal a cada jugada.
- [ ] Veo goles, tiros, córners, pérdidas y recuperaciones por zona, posesión estimada, recuperación tras pérdida, tramos de 10 minutos y avisos, por partes.
- [ ] Busco jugadas («pérdidas en campo propio») y las veo o guardo como clips en la carpeta del partido.
- [ ] En «Jugadores» veo lo de cada dorsal.
- [ ] En un partido, pestaña «Estadísticas», pregunto con mis palabras (escribiendo o con la voz) y me responde con los datos y las jugadas; me hace el informe con patrones y ejercicios que se crean en la pizarra, y guardo la respuesta en el partido.
- [ ] En la pestaña «Vídeo» elijo el vídeo de cada parte, pongo los colores de las camisetas y «Analizar con IA» mira el vídeo y me da posesión, pérdidas, recuperaciones, robos antes de 3 s y salidas de balón, con los colores que ha reconocido (sin pagar nada ni cuenta).
- [ ] En «Jugadas y clips» escribo «salidas de balón» o «robos antes de 3 segundos», veo cuántas hay y lo que se repite («con conducción: 7; 5 acabaron en pérdida»), etiqueto jugadas («central conduce») y las guardo como clips en la carpeta del partido.
- [ ] Ya no hay sección «Analista IA» en el menú.
- [ ] Se ve y se usa bien en el PC, el portátil, la tablet y el móvil.

### Fase 3 · criterios de aceptación (los comprueba Darío)

- [ ] Con la pizarra vacía aparece «Empezar con el asistente»; también está en la paleta.
- [ ] Escribo (o dicto) «7 jugadores en 2-3-1 en medio campo y 5 presionando a pares» y coloca mi 2-3-1 con portero y 5 rivales pegados a sus pares.
- [ ] Con los botones monto salida de balón, presión alta, ataque contra defensa, partido, rondo y posesión, y la vista previa cambia al momento.
- [ ] Elijo número de jugadores, portero, sistema y color de cada equipo, y si el rival defiende a pares o en bloque.
- [ ] En «Libre» digo «5 rojos sueltos, 4 conos alrededor, 3 balones en medio y un comodín verde en el medio» y lo coloca todo; puedo cambiar forma, cantidad y color de cada grupo y añadir más cosas con botones.
- [ ] El asistente abre en «Libre» y las demás situaciones están en el desplegable.
- [ ] Al dictar con el micrófono de la ventana no se corta aunque me quede callado; se para cuando lo vuelvo a pulsar.
- [ ] «Espacio libre» es césped sin líneas ni porterías, con las medidas que quiera (y ya no hay una opción repetida).
- [ ] «Deshacer» quita de una vez todo lo que ha colocado el asistente.
- [ ] Funciona sin internet y no pide cuenta ni dinero (el dictado del navegador sí puede necesitar internet; el micrófono del teclado vale siempre).

### Fase 2 · criterios de aceptación (los comprueba Darío)

- [ ] En «Mis ejercicios» creo un entrenamiento o una táctica con nombre y descripción, y aparece en su pestaña.
- [ ] Los ejercicios nuevos empiezan vacíos y en fútbol 7 (puedo elegir otro campo al crearlos).
- [ ] Abro, duplico y borro ejercicios; la miniatura muestra cómo es cada uno.
- [ ] Añado pasos, muevo jugadores y balón en cada uno y al reproducir se ve el movimiento.
- [ ] Las flechas de un paso se ven en ese paso (o en todos si lo elijo).
- [ ] Pongo el perfil a un jugador y lo giro en un paso.
- [ ] «Vídeo» genera un MP4 de la animación que se ve en la Galería y se manda por WhatsApp.
- [ ] Lo que tenía guardado antes sigue apareciendo.
- [ ] Encuentro las flechas (pase, desmarque, conducción) y puedo hacer doble flecha y curvarlas.
- [ ] Marco zonas con rectángulos y círculos (discontinuos o continuos, con o sin relleno) y dibujo a mano alzada; salen en la imagen y en el vídeo.
- [ ] Desde arriba abro un vídeo del partido (o una imagen) de la galería o de archivos, lo pauso, avanzo, dibujo encima, borro y hago captura.

### Fase 1 · criterios de aceptación (los comprueba Darío)

- [ ] Al abrir, la pizarra está vacía y puedo elegir fútbol 11, fútbol 7 o un espacio con mis medidas, completo o medio campo.
- [ ] Añado jugadores de varios colores, porteros, balón, conos, picas, escaleras, porterías, mini porterías, vallas, aros y muñecos donde quiero.
- [ ] Muevo, giro, cambio tamaño y color, pongo dorsal y nombre, duplico y borro cualquier cosa.
- [ ] Dibujo flechas de pase, desmarque y conducción (y las curvo) y escribo textos.
- [ ] Deshago y rehago sin límite práctico (botones y Ctrl+Z en el portátil).
- [ ] Cierro la app a mitad y al volver está igual.
- [ ] Guardo la pizarra como imagen y la comparto por WhatsApp desde el móvil.
- [ ] Todo es cómodo en el móvil (vertical), en la tablet y en el portátil.

### Fase 0 · criterios de aceptación (los comprueba Darío)

- [ ] En la tablet, arrastro fichas con el dedo sin que la página haga scroll, zoom ni seleccione texto.
- [ ] Con las 23 fichas en pantalla el arrastre se ve fluido (el panel marca cerca de 60 fps).
- [ ] «Exportar MP4» genera un archivo que se guarda en la tablet y se reproduce bien en la Galería y en WhatsApp.
- [ ] Lo mismo funciona en el portátil.
- [ ] Anotamos aquí qué método y configuración de vídeo usa cada dispositivo y cuánto tarda (tabla siguiente).

### Resultados de vídeo por dispositivo

Rellenar con el texto de «Copiar diagnóstico» que pase Darío.

| Dispositivo                                               | Navegador    | Método                 | Configuración                                                                          | Tiempo (vídeo de 10 s) | Tamaño    | FPS arrastre |
| --------------------------------------------------------- | ------------ | ---------------------- | -------------------------------------------------------------------------------------- | ---------------------- | --------- | ------------ |
| Entorno de desarrollo (Chromium headless, Linux, sin GPU) | Chromium 158 | WebCodecs + Mediabunny | `avc1.640028` H.264 High 4.0 · 1920×1080 · 30 fps · 8 Mbit/s · software (sin hardware) | 2,6 s                  | 509 KB    | ~60          |
| Entorno de desarrollo, plan B forzado                     | Chromium 158 | MediaRecorder          | `video/mp4;codecs=avc1` Constrained Baseline · 1280×720                                | 10,1 s (tiempo real)   | 372 KB    | —            |
| Tablet Lenovo                                             | pendiente    | pendiente              | pendiente                                                                              | pendiente              | pendiente | pendiente    |
| Portátil                                                  | pendiente    | pendiente              | pendiente                                                                              | pendiente              | pendiente | pendiente    |

Verificado con ffprobe en el entorno de desarrollo: H.264 High 4.0, 1920×1080, 30 fps exactos,
300 fotogramas, 10,0 s, `moov` antes de `mdat` y fotograma clave cada 2 s. Nota: el codificador
software de Chromium produce rango completo (`yuvj420p`); vigilar si algún reproductor lo muestra
con contraste distinto.

## Pendiente de comprobar en los dispositivos de Darío (§7 del guion)

- Versión de Chrome en la tablet Lenovo y si tiene lápiz (el panel muestra navegador, modelo y si
  ha detectado lápiz).
- Que Chrome Android codifica H.264 por hardware con WebCodecs (el panel lista lo admitido por
  hardware y por cualquier vía).
- Que el MP4 se guarda en la Galería y se reproduce en WhatsApp.
- Que el arrastre multitáctil de Konva funciona en la tablet (el panel muestra «arrastres
  simultáneos»). En Chromium con eventos táctiles simulados funciona con 2 fichas a la vez.
