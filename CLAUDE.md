# CLAUDE.md · Pizarra táctica animada de fútbol

Memoria del proyecto para cualquier sesión futura. El guion original completo lo tiene Darío; aquí
está su resumen, las decisiones tomadas y el estado de cada fase. **Léelo entero antes de tocar
nada** y lee también `AGENTS.md` (Next.js 16.5 tiene cambios respecto a lo que conoces: consulta
`node_modules/next/dist/docs/` antes de usar una API de Next).

## Cómo trabajamos (reglas del guion)

1. **Una fase cada vez.** Al terminarla: qué se ha hecho, cómo probarlo en la tablet y en el
   portátil (pasos concretos) y la lista de criterios de aceptación. No empezar la siguiente hasta
   que Darío confirme todos los criterios.
2. **Git:** commits pequeños y descriptivos. Una rama por fase (`fase-0-prototipo`, `fase-1-pwa`…)
   que se fusiona en `main` cuando Darío la aprueba. Etiqueta por fase aprobada (`v0.0`, `v0.1`…).
3. **Despliegue continuo:** cada push a `main` publica en GitHub Pages (workflow
   `.github/workflows/desplegar.yml`). Las ramas `fase-*` también publican, para probar la fase
   en revisión.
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
- Fútbol 11 (105 × 68 m), **fútbol 7** (Darío juega F7 con su equipo) y espacio libre con medidas.

**Petición expresa de Darío (8-dic-2026): la pizarra empieza VACÍA.** Él elige el campo (F11, F7,
espacio libre; completo o medio campo) y añade a mano lo que quiera: jugadores, porteros, balón,
conos, picas, **escaleras**, porterías, mini porterías, vallas, aros, muñecos, flechas (pase,
desmarque, conducción), líneas y texto. Nunca cargar 11 contra 11 por defecto; las formaciones
serán solo una opción que él elige. Referencia de estilo de uso: TacticalPad / KlippDraw.

**Seis apuestas diferenciales:** (1) dibujos anclados a jugadores por id que se recalculan en cada
fotograma; (2) animación con trayectorias curvas, retardo y duración por jugador; (3) capas
tácticas automáticas (bloque, último defensor, carriles, intervalos, Voronoi); (4) UX pensada
primero para el dedo; (5) modo presentación y exportación a vídeo sin servidor; (6) formato de
jugada abierto y versionado (JSON), que también es la entrada del asistente IA opcional.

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
React, Konva ni Next (lo impone una regla de ESLint). Animación, vídeo, deshacer e IA usan el mismo
modelo.

```
app/                  rutas de Next (export estático): / y /prototipo
src/
  core/               TypeScript puro con tests
    model/            tipos (Fase 0: modelo mínimo A/B; luego jugada versionada con schemaVersion)
    engine/           estadoEn(anim, t), tiempoIdaYVuelta, fotogramas a paso fijo
    geometry/         vectores, marcas del campo en metros, cámara metros ↔ píxeles
    io/               (Fase 4) exportar/importar .pizarra
  render/             pintores de canvas puros (pantalla y vídeo), EscenaKonva, reproductor rAF
  input/              bloqueo de gestos de la página (luego: gestor de punteros y gestos)
  ui/                 componentes Tailwind
  store/              Zustand (diagnóstico, exportación)
  export/             vídeo: configuración H.264, WebCodecs + Mediabunny, MediaRecorder, guardar
  diagnostico/        navegador, medidor de FPS, informe (Fase 0)
  storage/ workers/ ai/   (fases posteriores)
e2e/                  pruebas de humo Playwright
scripts/              servir-estatico.mjs (sirve out/ en la red local)
```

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
- `@playwright/test` fijado en 1.63.0 para coincidir con el Chromium preinstalado del entorno de
  Claude Code en la nube. En otra máquina: `npx playwright install chromium`.

## Repositorio y despliegue

- Repositorio: https://github.com/dariorolandmartinez/pizarra-tactica (público, requisito de
  GitHub Pages gratis). Todo el trabajo se sube aquí: es la copia permanente.
- Web: https://dariorolandmartinez.github.io/pizarra-tactica/ · prototipo de la Fase 0 en
  https://dariorolandmartinez.github.io/pizarra-tactica/prototipo/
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

| Fase | Contenido                                                                                           | Estado                                                                                                                                                                                                                                                                              |
| ---- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Prototipo de riesgos                                                                                | Implementada (`fase-0-prototipo`, sigue en `/prototipo`). **Sin probar en la tablet**: Darío prefirió pasar a la pizarra editable; los criterios de vídeo se comprobarán más adelante                                                                                               |
| 1    | **Pizarra editable** (nueva)                                                                        | En curso en `fase-1-pizarra-editable`: campo a elegir (F11/F7/libre, completo/medio, horizontal/vertical), empezar vacía, paleta de jugadores y material, editar, flechas y texto, deshacer/rehacer, autoguardado, exportar imagen. Recoge partes de las antiguas fases 2, 3, 4 y 5 |
| 2    | Esqueleto PWA instalable (antigua 1)                                                                | Pendiente                                                                                                                                                                                                                                                                           |
| 3    | Resto de campo, vistas y fichas (antiguas 2 y 3: perspectiva, capas de carriles, lazo, menú radial) | Pendiente                                                                                                                                                                                                                                                                           |
| 4    | Guardado local y plantillas                                                                         | Pendiente (la Fase 1 ya autoguarda la pizarra actual)                                                                                                                                                                                                                               |
| 5    | Telestración avanzada (anclaje a jugadores, dibujo inteligente, zonas)                              | Pendiente                                                                                                                                                                                                                                                                           |
| 6    | Polígonos dinámicos y capas                                                                         | Pendiente                                                                                                                                                                                                                                                                           |
| 7    | Motor de pasos (keyframes)                                                                          | Pendiente                                                                                                                                                                                                                                                                           |
| 8    | Control de la animación                                                                             | Pendiente                                                                                                                                                                                                                                                                           |
| 9    | Exportación a vídeo completa                                                                        | Pendiente                                                                                                                                                                                                                                                                           |
| 10   | Pulido, presentación y biblioteca                                                                   | Pendiente                                                                                                                                                                                                                                                                           |
| 11   | Asistente IA opcional                                                                               | Pendiente                                                                                                                                                                                                                                                                           |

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
