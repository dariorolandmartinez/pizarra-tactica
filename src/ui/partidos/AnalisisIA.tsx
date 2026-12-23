"use client";

import { useEffect, useRef, useState } from "react";
import { resumen } from "@/core/partidos/estadisticas";
import { crearEvento, type Evento, type Parte, type Partido } from "@/core/partidos/partido";
import { ejemplosSuficientes, type EjemploEquipo, type EquipoVisto } from "@/core/vision/equipos";
import {
  ejemplosDeEnsenanza,
  fusionarEventosIA,
  interpretarParte,
  modeloDeEquipos,
  type Interpretacion,
  type VisionParte,
} from "@/core/vision/interpretar";
import { eventosDe, idsConVideo } from "@/storage/partidos";
import {
  ajustesAprendidos,
  descartadasDe,
  ejemplosRecordados,
  guardarAjustesAprendidos,
  guardarVision,
  recordarEjemplos,
  visionesDe,
} from "@/storage/vision";
import {
  entrenarAjustes,
  hayParaEntrenar,
  verdadDe,
  type Puntuacion,
} from "@/core/vision/entrenar";
import { AJUSTES_POR_DEFECTO, type AjustesPosesion } from "@/core/vision/posesion";
import { useVideosPartido } from "@/store/videosPartido";
import { unirLoVisto, type VistoDeUnVideo } from "@/core/vision/unir";
import { PosiblesJugadas } from "./PosiblesJugadas";
import { VerLoVisto } from "./VerLoVisto";
import type { Calidad } from "@/vision/analizarVideo";
import { mantenerPantallaEncendida } from "@/export/guardar";
import { useCambiosPartido } from "@/store/cambiosPartido";
import { Boton } from "../Boton";
import { relojMs } from "../reloj";
import { IconoAsistente } from "../iconos";
import { SelectorColor, Segmentos } from "./comun";
import { EnsenarEquipos } from "./EnsenarEquipos";
import { esJugada, recortarJugadas } from "./recortarJugadas";

interface Informe {
  readonly parte: Parte;
  readonly lineas: readonly string[];
  readonly aviso?: string;
  readonly equipos: readonly { nombre: string; elegido: string; color: string; parte: number }[];
}

const NOMBRE_EQUIPO: Record<Exclude<EquipoVisto, "otro">, string> = {
  nosotros: "Mi equipo",
  rival: "Rival",
  portero: "Mi portero",
};

const pct = (x: number) => `${Math.round(x * 100)} %`;

function tiempoRestante(s: number): string {
  if (s < 60) return "segundos";
  const min = Math.round(s / 60);
  return min === 1 ? "1 minuto" : `${min} minutos`;
}

/** Hacia dónde atacamos en esa parte (en la 2ª, al revés que en la 1ª). */
function ataqueEn(
  camara: Partido["camaraCentro"],
  parte: Parte,
): "derecha" | "izquierda" | undefined {
  if (!camara) return undefined;
  if (parte === 1) return camara;
  return camara === "derecha" ? "izquierda" : "derecha";
}

/** Lo que se cuenta de cada parte después de interpretar lo visto. */
function informeDe(
  parte: Parte,
  r: Interpretacion,
  nuevos: readonly Evento[],
  duracion: number,
  colores: Record<"nosotros" | "rival" | "portero", string>,
  partido: Partido,
  ejemplos: number,
  recordados = false,
  camara: Partido["camaraCentro"] = partido.camaraCentro,
): Informe {
  const temp = { ...partido, duracionParte: [duracion, duracion] as const };
  const res = resumen(temp, nuevos, parte);
  const salidas = nuevos.filter((e) => e.tipo === "salidaBalon").length;
  const rapidos = nuevos.filter((e) => e.etiquetas?.some((x) => x.startsWith("robo"))).length;
  const jugadas = nuevos.filter((e) => !e.tipo.startsWith("posesion")).length;
  return {
    parte,
    lineas: [
      `Fotogramas analizados: ${r.fotogramas}; balón visto en el ${pct(r.conBalon)}; ${r.mediaJugadores.toFixed(1).replace(".", ",")} jugadores de media por imagen.`,
      ...(r.ajenos >= 0.01
        ? [
            `No eran tu partido (cámara en otro campo o sin césped): ${pct(r.ajenos)} de las imágenes; no cuentan.`,
          ]
        : []),
      ejemplos > 0
        ? `Equipos: aprendidos de ${ejemplos} jugadores que le has enseñado${recordados ? " (en otro partido con estas camisetas)" : ""}.`
        : "Equipos: adivinados por los colores (enséñale quién es quién para que acierte más).",
      res.posesion === null
        ? "No he podido estimar la posesión."
        : `Posesión estimada: ${res.posesion} %.`,
      `${res.perdidas.total} pérdidas y ${res.recuperaciones.total} recuperaciones; ${rapidos} robos antes de 3 s; ${salidas} salidas de balón desde el portero.`,
      res.recuperacionMedia === null
        ? ""
        : `Tras perder, recuperáis en ${String(res.recuperacionMedia).replace(".", ",")} s de media.`,
      jugadas > 0 ? `${jugadas} jugadas: dale a «Ver» en «Jugadas y clips».` : "",
      camara
        ? nuevos.some((e) => e.zonaAuto)
          ? `Campo de cada jugada: calculado por el giro de la cámara (${nuevos.filter((e) => e.zonaAuto && e.zona === "rival").length} en campo rival, ${nuevos.filter((e) => e.zonaAuto && e.zona === "propio").length} en campo propio).`
          : "La cámara apenas gira en esta parte: no puedo saber el campo de las jugadas."
        : "",
    ].filter(Boolean),
    equipos: (["nosotros", "rival", "portero"] as const).flatMap((e) =>
      r.colorVisto[e]
        ? [
            {
              nombre: NOMBRE_EQUIPO[e],
              elegido: colores[e],
              color: r.colorVisto[e],
              parte: r.reparto[e],
            },
          ]
        : [],
    ),
    ...(r.mediaJugadores < 4
      ? {
          aviso:
            "Veo pocos jugadores por imagen: revisa que la cámara abarque el juego y que sea un vídeo de partido.",
        }
      : r.conBalon < 0.3
        ? {
            aviso:
              "Casi no he visto el balón (en plano abierto es muy pequeño), así que calculo quién lo tiene por los jugadores que están en el centro de la imagen, que es donde apunta la cámara. Revisa las jugadas con «Ver» antes de sacar conclusiones.",
          }
        : {}),
  };
}

/**
 * «Analizar con IA»: la IA mira el vídeo de cada parte (gratis, en el dispositivo), detecta
 * jugadores y balón, y saca posesión, pérdidas, recuperaciones, salidas de balón, robos rápidos
 * y conducciones. Sustituye las jugadas que la IA hubiera sacado antes de esa parte.
 */
export function AnalisisIA({
  partido,
  eventos,
  alResultado,
  alActualizarPartido,
  alVerResultados,
  alAnadir,
}: {
  partido: Partido;
  eventos: readonly Evento[];
  alResultado: (parte: Parte, nuevos: Evento[], duracion: number) => void;
  alActualizarPartido: (p: Partido) => void;
  alVerResultados: (donde: "estadisticas" | "jugadas") => void;
  /** Una jugada confirmada de las que propone la IA (cuenta como marcada a mano). */
  alAnadir: (e: Evento) => void;
}) {
  const videos = useVideosPartido((s) => s.videos);
  const delPartido = useVideosPartido((s) => s.partidoId === partido.id);
  const [calidad, setCalidad] = useState<Calidad>("rapida");
  const [progreso, setProgreso] = useState<{
    parte: Parte;
    f: number;
    quedanS: number | null;
    /** Después de mirar el vídeo, la IA recorta el clip de cada jugada. */
    recorte?: { hechos: number; total: number };
    /** Reinterpretando con lo que le ha enseñado Darío. */
    aprendiendo?: boolean;
    /** Probando ajustes con sus revisiones. */
    entrenando?: boolean;
  } | null>(null);
  const [informes, setInformes] = useState<Informe[]>([]);
  const [visiones, setVisiones] = useState<VisionParte[]>([]);
  const [recordados, setRecordados] = useState<EjemploEquipo[]>([]);
  const [ensenando, setEnsenando] = useState(false);
  /** Parte cuyo «lo que ha visto la IA» se está mirando encima del vídeo. */
  const [viendo, setViendo] = useState<Parte | null>(null);
  const [ajustes, setAjustes] = useState<AjustesPosesion | null>(null);
  const [entreno, setEntreno] = useState<{
    antes: Puntuacion;
    despues: Puntuacion;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelar = useRef<AbortController | null>(null);
  const partes = ([1, 2] as const).filter((p) => delPartido && videos[p]);
  const yaIA = eventos.some((e) => e.fuente === "ia");

  const colores = {
    nosotros: partido.colorPropio,
    rival: partido.colorRival,
    portero: partido.colorPortero ?? "#16a34a",
  };

  // Lo que la IA ya vio de este partido (para reinterpretar sin volver a mirar el vídeo).
  useEffect(() => {
    let vivo = true;
    void Promise.all([
      visionesDe(partido.id),
      ejemplosRecordados(colores.nosotros, colores.rival),
      ajustesAprendidos(),
    ]).then(([v, r, a]) => {
      if (!vivo) return;
      setVisiones(v);
      setRecordados(r);
      setAjustes(a);
    });
    return () => {
      vivo = false;
    };
  }, [partido.id, colores.nosotros, colores.rival]);

  const ejemplosPropios = ejemplosDeEnsenanza(visiones, partido.ensenanza);
  const usaRecordados = !ejemplosSuficientes(ejemplosPropios) && ejemplosSuficientes(recordados);

  /**
   * Interpreta lo visto (al instante): equipos con lo enseñado (o recordado, o adivinado),
   * posesión y jugadas. Lo que Darío puso en las jugadas que siguen se conserva. Si el vídeo de la
   * parte está elegido, recorta el clip de las jugadas nuevas.
   */
  const interpretar = async (
    vs: readonly VisionParte[],
    ensenanza: Partido["ensenanza"],
    senal?: AbortSignal,
    conAjustes: AjustesPosesion | null = ajustes,
    camara: Partido["camaraCentro"] = partido.camaraCentro,
  ) => {
    const propios = ejemplosDeEnsenanza(vs, ensenanza);
    const ejemplos = ejemplosSuficientes(propios) ? propios : recordados;
    const modelo = modeloDeEquipos(vs, colores, ejemplos);
    const actuales = await eventosDe(partido.id);
    const nuevosInformes: Informe[] = [];
    for (const v of vs) {
      const ataque = ataqueEn(camara, v.parte);
      const r = interpretarParte(v, modelo, crearEvento, conAjustes ?? AJUSTES_POR_DEFECTO, ataque);
      const nuevos = fusionarEventosIA(
        actuales.filter((e) => e.parte === v.parte),
        r.eventos,
      );
      alResultado(v.parte, nuevos, v.duracion);
      nuevosInformes.push(
        informeDe(
          v.parte,
          r,
          nuevos,
          v.duracion,
          colores,
          partido,
          ejemplos.length,
          ejemplos !== propios,
          camara,
        ),
      );
      setInformes([...nuevosInformes]);
      const videoParte = delPartido ? videos[v.parte] : undefined;
      if (videoParte) {
        const conVideo = await idsConVideo(partido.id);
        const faltan = nuevos.filter((e) => esJugada(e) && !conVideo.has(e.id));
        if (faltan.length > 0) {
          setProgreso({
            parte: v.parte,
            f: 0,
            quedanS: null,
            recorte: { hechos: 0, total: faltan.length },
          });
          await recortarJugadas(videoParte, partido.id, faltan, {
            ...(senal ? { senal } : {}),
            alProgreso: (h, t) =>
              setProgreso({
                parte: v.parte,
                f: h / t,
                quedanS: null,
                recorte: { hechos: h, total: t },
              }),
          });
          setProgreso(null);
        }
      }
    }
    useCambiosPartido.getState().avisar();
  };

  const analizar = async () => {
    setError(null);
    setInformes([]);
    const control = new AbortController();
    cancelar.current = control;
    const soltarPantalla = await mantenerPantallaEncendida();
    try {
      const { analizarVideo } = await import("@/vision/analizarVideo");
      const vistas: VisionParte[] = visiones.filter((v) => !partes.includes(v.parte));
      for (const parte of partes) {
        setProgreso({ parte, f: 0, quedanS: null });
        const inicio = relojMs();
        const { trozos, duracion: total } = videos[parte]!;
        // La parte puede venir en varios vídeos: se miran uno detrás de otro y se unen.
        const vistos: VistoDeUnVideo[] = [];
        let hecho = 0;
        for (const [k, trozo] of trozos.entries()) {
          const visto = await analizarVideo(trozo.archivo, {
            calidad,
            prefijo: trozos.length > 1 ? `${parte}.${k + 1}` : String(parte),
            senal: control.signal,
            alProgreso: (fv) => {
              const f =
                total > 0 ? (hecho + fv * trozo.duracion) / total : (k + fv) / trozos.length;
              const pasado = (relojMs() - inicio) / 1000;
              // La estimación solo es fiable cuando ya va algo avanzado.
              const quedanS = f > 0.03 && pasado > 10 ? (pasado * (1 - f)) / f : null;
              setProgreso({ parte, f, quedanS });
            },
          });
          vistos.push(visto);
          hecho += visto.duracion || trozo.duracion;
        }
        const lo = unirLoVisto(vistos);
        const vision: VisionParte = {
          id: `${partido.id}|${parte}`,
          partidoId: partido.id,
          parte,
          duracion: lo.duracion,
          fotogramas: lo.fotogramas,
          recortes: lo.recortes,
        };
        await guardarVision(vision);
        vistas.push(vision);
      }
      vistas.sort((a, b) => a.parte - b.parte);
      setVisiones(vistas);
      setProgreso(null);
      // Los recortes de esta vez son nuevos: lo enseñado antes con otros recortes ya no vale.
      const ensenanza = ejemplosSuficientes(ejemplosDeEnsenanza(vistas, partido.ensenanza))
        ? partido.ensenanza
        : undefined;
      await interpretar(vistas, ensenanza, control.signal);
      // Si aún no sabe quién es quién (ni lo recuerda de otro partido), se lo pregunta.
      if (
        !ensenanza &&
        !ejemplosSuficientes(recordados) &&
        vistas.some((v) => v.recortes.length > 0)
      ) {
        setEnsenando(true);
      }
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === "AbortError"
          ? "Análisis cancelado."
          : e instanceof Error
            ? `No se pudo analizar: ${e.message}`
            : "No se pudo analizar el vídeo",
      );
    } finally {
      setProgreso(null);
      cancelar.current = null;
      soltarPantalla();
    }
  };

  /** Entrena con lo revisado en este partido y lo vuelve a interpretar con lo aprendido. */
  const entrenar = async () => {
    setError(null);
    const [descartadas, actuales] = await Promise.all([
      descartadasDe(partido.id),
      eventosDe(partido.id),
    ]);
    const verdad = verdadDe(actuales, descartadas);
    if (!hayParaEntrenar(verdad)) {
      setError(
        "Para entrenarla, revisa antes unas cuantas jugadas: ✓ en las que estén bien, × en las que estén mal y marca con la botonera las que se le hayan escapado.",
      );
      return;
    }
    const propios = ejemplosDeEnsenanza(visiones, partido.ensenanza);
    const modelo = modeloDeEquipos(
      visiones,
      colores,
      ejemplosSuficientes(propios) ? propios : recordados,
    );
    setProgreso({ parte: visiones[0]?.parte ?? 1, f: 0, quedanS: null, entrenando: true });
    try {
      const r = await entrenarAjustes(
        visiones,
        modelo,
        verdad,
        crearEvento,
        ajustes ?? AJUSTES_POR_DEFECTO,
        {
          alProgreso: (f) =>
            setProgreso({ parte: visiones[0]?.parte ?? 1, f, quedanS: null, entrenando: true }),
          ceder: () => new Promise((res) => setTimeout(res, 0)),
        },
      );
      await guardarAjustesAprendidos(r.ajustes);
      setAjustes(r.ajustes);
      setEntreno({ antes: r.antes, despues: r.despues });
      await interpretar(visiones, partido.ensenanza, undefined, r.ajustes);
    } finally {
      setProgreso(null);
    }
  };

  const guardarEnsenanza = async (ensenanza: Record<string, EquipoVisto>) => {
    setEnsenando(false);
    const actualizado = { ...partido, ensenanza };
    alActualizarPartido(actualizado);
    const ejemplos = ejemplosDeEnsenanza(visiones, ensenanza);
    await recordarEjemplos(colores.nosotros, colores.rival, ejemplos);
    setRecordados(ejemplos);
    setProgreso({ parte: visiones[0]?.parte ?? 1, f: 1, quedanS: null, aprendiendo: true });
    try {
      await interpretar(visiones, ensenanza);
    } finally {
      setProgreso(null);
    }
  };

  return (
    <section
      className="flex flex-col gap-3 rounded-2xl bg-amber-400/8 p-4 ring-1 ring-amber-300/25"
      data-testid="analisis-ia"
    >
      <div className="flex items-center gap-2">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-400 text-white">
          <IconoAsistente />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold">Analizar con IA</h3>
          <p className="text-[12px] text-white/60">
            La IA mira el vídeo (gratis, en este dispositivo): jugadores, balón y quién lo tiene.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["Mi equipo", "colorPropio"],
            ["Rival", "colorRival"],
            ["Mi portero", "colorPortero"],
          ] as const
        ).map(([texto, campo]) => (
          <div key={campo} className="flex flex-col gap-1.5 text-[13px] text-white/70">
            Camiseta · {texto}
            <SelectorColor
              etiqueta={`Camiseta ${texto}`}
              valor={partido[campo] ?? "#16a34a"}
              alCambiar={(c) => alActualizarPartido({ ...partido, [campo]: c })}
            />
          </div>
        ))}
      </div>
      <Segmentos
        etiqueta="¿Cámara en el centro del campo?"
        valor={partido.camaraCentro ?? "no"}
        alCambiar={(v) => {
          const { camaraCentro: _c, ...resto } = partido;
          void _c;
          const camara = v === "no" ? undefined : v;
          alActualizarPartido(camara ? { ...resto, camaraCentro: camara } : resto);
          if (visiones.length > 0)
            void interpretar(visiones, partido.ensenanza, undefined, ajustes, camara);
        }}
        opciones={[
          { valor: "no", texto: "No" },
          { valor: "derecha", texto: "Sí · en la 1ª atacamos →" },
          { valor: "izquierda", texto: "Sí · en la 1ª atacamos ←" },
        ]}
      />
      <Segmentos
        etiqueta="Calidad"
        valor={calidad}
        alCambiar={setCalidad}
        opciones={[
          { valor: "rapida", texto: "Rápida" },
          { valor: "precisa", texto: "Precisa (más lenta)" },
        ]}
      />

      {partes.length === 0 ? (
        <p className="text-[14px] text-white/70">
          Elige abajo el vídeo de la 1ª parte (o del partido entero) y, si lo tienes, el de la 2ª.
        </p>
      ) : progreso ? (
        <div className="flex flex-col gap-1.5" role="status">
          <span className="text-[14px]">
            {progreso.entrenando
              ? `Entrenando con tus revisiones… ${Math.round(progreso.f * 100)} %`
              : progreso.aprendiendo
                ? "Aprendiendo de lo que le has enseñado…"
                : progreso.recorte
                  ? `Recortando los clips de las jugadas de la ${progreso.parte}ª parte… ${progreso.recorte.hechos} de ${progreso.recorte.total}`
                  : `Analizando la ${progreso.parte}ª parte… ${Math.round(progreso.f * 100)} %`}
            {progreso.quedanS !== null && ` · quedan unos ${tiempoRestante(progreso.quedanS)}`}
          </span>
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-amber-400"
              style={{ width: `${Math.round(progreso.f * 100)}%` }}
            />
          </div>
          <span className="text-[12px] text-white/50">
            Puedes mirar otras pestañas o programas mientras tanto, pero no cierres esta página.
          </span>
          <Boton
            variante="fantasma"
            className="self-start"
            onClick={() => cancelar.current?.abort()}
          >
            Cancelar
          </Boton>
        </div>
      ) : (
        <Boton variante="principal" className="self-start" onClick={() => void analizar()}>
          {partes.length === 2
            ? "Analizar las dos partes con IA"
            : `Analizar la ${partes[0]}ª parte con IA`}
        </Boton>
      )}
      {visiones.length > 0 && !progreso && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 p-3 text-[14px]"
          data-testid="estado-ensenanza"
        >
          <span className="mr-auto">
            {ejemplosSuficientes(ejemplosPropios)
              ? `La IA ya sabe quién es quién: ${ejemplosPropios.length} jugadores que le enseñaste.`
              : usaRecordados
                ? "La IA usa lo que aprendió en otro partido con estas camisetas."
                : "La IA está adivinando los equipos por los colores: enséñale quién es quién."}
          </span>
          <Boton
            variante={ejemplosSuficientes(ejemplosPropios) ? "normal" : "principal"}
            onClick={() => setEnsenando(true)}
          >
            {ejemplosSuficientes(ejemplosPropios)
              ? "Corregir lo enseñado"
              : "Enseñar a la IA quién es quién"}
          </Boton>
        </div>
      )}
      {visiones.length > 0 && !progreso && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 p-3 text-[14px]"
          data-testid="ver-ia"
        >
          <span className="mr-auto">
            Comprueba con tus ojos lo que ha visto: el balón (círculo amarillo) y los jugadores.
          </span>
          {[...visiones]
            .sort((a, b) => a.parte - b.parte)
            .map((v) => (
              <Boton
                key={v.parte}
                disabled={!(delPartido && videos[v.parte])}
                onClick={() => setViendo(v.parte)}
              >
                Ver lo que ha visto la IA · {v.parte}ª
              </Boton>
            ))}
          {visiones.some((v) => !(delPartido && videos[v.parte])) && (
            <span className="w-full text-[12px] text-white/50">
              Para verlo, elige abajo el vídeo de esa parte.
            </span>
          )}
        </div>
      )}
      {viendo !== null &&
        (() => {
          const v = visiones.find((x) => x.parte === viendo);
          const video = delPartido ? videos[viendo] : undefined;
          return v && video ? (
            <VerLoVisto
              parte={viendo}
              fotogramas={v.fotogramas}
              video={video}
              alCerrar={() => setViendo(null)}
            />
          ) : null;
        })()}
      {visiones.length > 0 && !progreso && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 p-3 text-[14px]"
          data-testid="entrenar-ia"
        >
          <span className="mr-auto">
            {entreno
              ? `Entrenada con ${entreno.antes.total} cosas que revisaste. Antes: ${entreno.antes.aciertos} bien y ${entreno.antes.fallos} errores repetidos. Ahora: ${entreno.despues.aciertos} bien y ${entreno.despues.fallos} errores. Lo usará también en los próximos partidos.`
              : ajustes
                ? "La IA usa lo que aprendió de tus revisiones. Revisa más jugadas (✓ / ×) y vuelve a entrenarla."
                : "Revisa sus jugadas en «Jugadas y clips» (✓ si está bien, × si está mal, y marca las que falten) y entrénala."}
          </span>
          <Boton onClick={() => void entrenar()}>Entrenar con mis revisiones</Boton>
        </div>
      )}
      <PosiblesJugadas
        partido={partido}
        visiones={visiones}
        eventos={eventos}
        alAnadir={alAnadir}
      />
      {ensenando && (
        <EnsenarEquipos
          visiones={visiones}
          inicial={partido.ensenanza ?? {}}
          colores={{ ...colores, otro: "#64748b" }}
          alGuardar={(e) => void guardarEnsenanza(e)}
          alCerrar={() => setEnsenando(false)}
        />
      )}
      {yaIA && !progreso && informes.length === 0 && (
        <p className="text-[12px] text-white/50">
          Este partido ya tiene jugadas sacadas por la IA; si vuelves a analizar, se sustituyen.
        </p>
      )}
      {error && <p className="text-[14px] text-red-200">{error}</p>}
      {informes.map((inf) => (
        <div
          key={inf.parte}
          className="flex flex-col gap-1 rounded-xl bg-slate-900/80 p-3"
          data-testid="informe-ia"
        >
          <p className="text-[14px] font-semibold">{inf.parte}ª parte</p>
          {inf.lineas.map((l) => (
            <p key={l} className="text-[13px] text-white/80">
              {l}
            </p>
          ))}
          {inf.equipos.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-white/80">
              <span>Así se ven las camisetas en el vídeo:</span>
              {inf.equipos.map((e) => (
                <span
                  key={e.nombre}
                  className="inline-flex items-center gap-1"
                  title={`Elegido ${e.elegido} · visto ${e.color}`}
                >
                  <span
                    className="h-4 w-4 rounded-full ring-1 ring-white/40"
                    style={{ background: e.elegido }}
                  />
                  →
                  <span
                    className="h-4 w-4 rounded-full ring-1 ring-white/40"
                    style={{ background: e.color }}
                  />
                  <span className="ml-0.5">
                    {e.nombre} ({pct(e.parte)})
                  </span>
                </span>
              ))}
            </div>
          )}
          {inf.aviso && <p className="text-[13px] text-amber-200">{inf.aviso}</p>}
        </div>
      ))}
      {informes.length > 0 && !progreso && (
        <div className="flex flex-wrap gap-2">
          <Boton onClick={() => alVerResultados("estadisticas")}>Ver estadísticas</Boton>
          <Boton onClick={() => alVerResultados("jugadas")}>Ver jugadas y clips</Boton>
        </div>
      )}
      <p className="text-[12px] text-white/45">
        La IA saca lo que se puede ver de la posesión (quién tiene el balón y cuándo cambia). Pases,
        tiros, zonas y dorsales no los distingue: márcalos tú con la botonera o etiqueta los clips.
        La primera vez descarga el modelo (unos MB). Lo que ve se guarda: cuando le enseñas quién es
        quién, el partido se reanaliza al momento sin volver a mirar el vídeo.
      </p>
    </section>
  );
}
