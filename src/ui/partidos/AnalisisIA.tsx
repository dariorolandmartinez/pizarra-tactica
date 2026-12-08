"use client";

import { useRef, useState } from "react";
import { resumen } from "@/core/partidos/estadisticas";
import { crearEvento, type Evento, type Parte, type Partido } from "@/core/partidos/partido";
import { eventosDeVision, jugadasDeTramos, tramosDePosesion } from "@/core/vision/posesion";
import { useVideosPartido } from "@/store/videosPartido";
import type { EquipoVisto } from "@/core/vision/equipos";
import type { Calidad } from "@/vision/analizarVideo";
import { mantenerPantallaEncendida } from "@/export/guardar";
import { useCambiosPartido } from "@/store/cambiosPartido";
import { Boton } from "../Boton";
import { relojMs } from "../reloj";
import { IconoAsistente } from "../iconos";
import { SelectorColor, Segmentos } from "./comun";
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
}: {
  partido: Partido;
  eventos: readonly Evento[];
  alResultado: (parte: Parte, nuevos: Evento[], duracion: number) => void;
  alActualizarPartido: (p: Partido) => void;
  alVerResultados: (donde: "estadisticas" | "jugadas") => void;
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
  } | null>(null);
  const [informes, setInformes] = useState<Informe[]>([]);
  const [error, setError] = useState<string | null>(null);
  const cancelar = useRef<AbortController | null>(null);
  const partes = ([1, 2] as const).filter((p) => delPartido && videos[p]);
  const yaIA = eventos.some((e) => e.fuente === "ia");

  const analizar = async () => {
    setError(null);
    setInformes([]);
    const control = new AbortController();
    cancelar.current = control;
    const soltarPantalla = await mantenerPantallaEncendida();
    try {
      const { analizarVideo } = await import("@/vision/analizarVideo");
      const nuevosInformes: Informe[] = [];
      for (const parte of partes) {
        setProgreso({ parte, f: 0, quedanS: null });
        const inicio = relojMs();
        const colores = {
          nosotros: partido.colorPropio,
          rival: partido.colorRival,
          portero: partido.colorPortero ?? "#16a34a",
        };
        const r = await analizarVideo(videos[parte]!.archivo, {
          colores,
          calidad,
          senal: control.signal,
          alProgreso: (f) => {
            const pasado = (relojMs() - inicio) / 1000;
            // La estimación solo es fiable cuando ya va algo avanzado.
            const quedanS = f > 0.03 && pasado > 10 ? (pasado * (1 - f)) / f : null;
            setProgreso({ parte, f, quedanS });
          },
        });
        const tramos = tramosDePosesion(r.muestras);
        const nuevos = eventosDeVision(partido.id, parte, jugadasDeTramos(tramos), crearEvento);
        alResultado(parte, nuevos, r.duracion);
        const temp = { ...partido, duracionParte: [r.duracion, r.duracion] as const };
        const res = resumen(temp, nuevos, parte);
        const salidas = nuevos.filter((e) => e.tipo === "salidaBalon").length;
        const rapidos = nuevos.filter((e) => e.etiquetas?.some((x) => x.startsWith("robo"))).length;
        nuevosInformes.push({
          parte,
          lineas: [
            `Fotogramas analizados: ${r.fotogramas}; balón visto en el ${pct(r.conBalon)}; ${r.mediaJugadores.toFixed(1).replace(".", ",")} jugadores de media por imagen.`,
            res.posesion === null
              ? "No he podido estimar la posesión."
              : `Posesión estimada: ${res.posesion} %.`,
            `${res.perdidas.total} pérdidas y ${res.recuperaciones.total} recuperaciones; ${rapidos} robos antes de 3 s; ${salidas} salidas de balón desde el portero.`,
            res.recuperacionMedia === null
              ? ""
              : `Tras perder, recuperáis en ${String(res.recuperacionMedia).replace(".", ",")} s de media.`,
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
        });
        setInformes([...nuevosInformes]);
        // Recorta y guarda el clip de cada jugada: «Ver» funcionará sin volver a elegir el vídeo.
        const jugadas = nuevos.filter(esJugada);
        if (jugadas.length > 0) {
          const total = jugadas.length;
          setProgreso({ parte, f: 0, quedanS: null, recorte: { hechos: 0, total } });
          const hechos = await recortarJugadas(
            videos[parte]!.archivo,
            partido.id,
            jugadas,
            r.duracion,
            {
              senal: control.signal,
              alProgreso: (h, t) =>
                setProgreso({ parte, f: h / t, quedanS: null, recorte: { hechos: h, total: t } }),
            },
          );
          useCambiosPartido.getState().avisar();
          const ultimo = nuevosInformes.pop()!;
          nuevosInformes.push({
            ...ultimo,
            lineas: [
              ...ultimo.lineas,
              `He recortado ${hechos} clips de jugadas: dale a «Ver» en «Jugadas y clips».`,
            ],
          });
          setInformes([...nuevosInformes]);
        }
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

  return (
    <section
      className="flex flex-col gap-3 rounded-2xl bg-amber-400/8 p-4 ring-1 ring-amber-300/25"
      data-testid="analisis-ia"
    >
      <div className="flex items-center gap-2">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-400 text-slate-950">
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
            {progreso.recorte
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
        La primera vez descarga el modelo (unos MB). Si los colores reconocidos no cuadran con las
        camisetas, cámbialos arriba y vuelve a analizar.
      </p>
    </section>
  );
}
