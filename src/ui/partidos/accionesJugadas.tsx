"use client";

import { useId, useState, type ReactNode } from "react";
import { crearClip } from "@/core/clips/clip";
import { describirEvento } from "@/core/partidos/estadisticas";
import type { Evento, Parte, Partido } from "@/core/partidos/partido";
import { carpetaPorNombre, guardarClip } from "@/storage/clips";
import { useCambiosPartido } from "@/store/cambiosPartido";
import { tipoDeArchivo, useMedia } from "@/store/media";
import { useVideosPartido, type VideoParte } from "@/store/videosPartido";
import { Boton } from "../Boton";
import { fechaCorta } from "./comun";

/** Segundos antes y después de la jugada que entran en su clip. */
export const ANTES_S = 8;
export const DESPUES_S = 4;
const SIN_VIDEOS: Partial<Record<Parte, VideoParte>> = {};

/**
 * Ver una jugada en el visor (con el tramo marcado) y guardar jugadas como clips en la carpeta
 * del partido (o en `carpetaClips`, p. ej. «Salidas de balón · vs Maracena»). Si falta el vídeo
 * de la parte, `estado` muestra cómo elegirlo.
 */
export function useAccionesJugadas(partido: Partido, carpetaClips?: string) {
  const idEntrada = useId();
  const [progreso, setProgreso] = useState<{ hechos: number; total: number } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [parteSinVideo, setParteSinVideo] = useState<Parte | null>(null);
  const videosGuardados = useVideosPartido((s) => s.videos);
  const delPartido = useVideosPartido((s) => s.partidoId === partido.id);
  const videos = delPartido ? videosGuardados : SIN_VIDEOS;
  const fijarVideo = useVideosPartido((s) => s.fijar);
  const abrir = useMedia((s) => s.abrir);

  const carpeta = carpetaClips ?? `vs ${partido.rival} · ${fechaCorta(partido.fecha)}`;
  const duracion = (p: Parte) => partido.duracionParte[p - 1] ?? Infinity;
  const tramo = (e: Evento) => ({
    inicio: Math.max(0, e.t - ANTES_S),
    fin: Math.min(duracion(e.parte), e.t + DESPUES_S),
  });

  const ver = (e: Evento) => {
    const v = videos[e.parte];
    if (!v) {
      setParteSinVideo(e.parte);
      return;
    }
    abrir(v.archivo, tramo(e), { partidoId: partido.id, carpeta });
  };

  const guardarComoClips = async (jugadas: readonly Evento[]) => {
    const conVideo = jugadas.filter((e) => videos[e.parte]);
    const faltan = jugadas.find((e) => !videos[e.parte]);
    if (conVideo.length === 0) {
      if (faltan) setParteSinVideo(faltan.parte);
      return;
    }
    setProgreso({ hechos: 0, total: conVideo.length });
    try {
      const { recortarVideo, miniaturaDeVideo } = await import("@/export/recortar");
      const destino = await carpetaPorNombre(carpeta);
      for (const [i, e] of conVideo.entries()) {
        const archivo = videos[e.parte]!.archivo;
        const { inicio, fin } = tramo(e);
        const blob = await recortarVideo(archivo, inicio, fin);
        const miniatura = await miniaturaDeVideo(archivo, e.t).catch(() => null);
        const clip = crearClip({
          nombre: `vs ${partido.rival} · ${describirEvento(e)}`,
          carpetaId: destino.id,
          duracion: fin - inicio,
          ancho: 0,
          alto: 0,
          origen: { archivo: archivo.name, inicio, fin },
          paradas: [],
          partidoId: partido.id,
        });
        await guardarClip(clip, blob, miniatura);
        setProgreso({ hechos: i + 1, total: conVideo.length });
      }
      useCambiosPartido.getState().avisar();
      setAviso(
        `${conVideo.length} ${conVideo.length === 1 ? "clip guardado" : "clips guardados"} en «${carpeta}»` +
          (faltan ? ". Para el resto, elige el vídeo de su parte." : ""),
      );
    } catch (err) {
      setAviso(err instanceof Error ? err.message : "No se pudieron guardar los clips");
    } finally {
      setProgreso(null);
    }
  };

  /** Entrada de archivo oculta, aviso para elegir vídeo, progreso y resultado. */
  const estado: ReactNode = (
    <>
      <input
        id={idEntrada}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(ev) => {
          const f = ev.target.files?.[0];
          ev.target.value = "";
          if (f && parteSinVideo && tipoDeArchivo(f) === "video") {
            fijarVideo(partido.id, parteSinVideo, f);
            setParteSinVideo(null);
          }
        }}
      />
      {parteSinVideo && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-400/10 p-3 text-[14px] ring-1 ring-amber-300/25">
          <span className="mr-auto">
            Para ver o recortar, elige el vídeo de la {parteSinVideo}ª parte.
          </span>
          <label
            htmlFor={idEntrada}
            className="inline-flex min-h-10 cursor-pointer items-center rounded-xl bg-amber-400 px-3 font-semibold text-slate-950"
          >
            Elegir vídeo
          </label>
        </div>
      )}
      {progreso && (
        <p role="status" className="text-[14px] text-white/75">
          Guardando clips… {progreso.hechos} de {progreso.total}
        </p>
      )}
      {aviso && (
        <p role="status" className="text-[14px] text-emerald-300">
          {aviso}
        </p>
      )}
    </>
  );

  return { ver, guardarComoClips, ocupado: progreso !== null, estado };
}

const ETIQUETAS_RAPIDAS = [
  "central conduce",
  "pase al portero",
  "por dentro",
  "por banda",
  "balón largo",
  "presión alta",
];

/** Etiquetas de una jugada: las que tiene y botones para añadir o quitar. */
function Etiquetas({ e, alCambiar }: { e: Evento; alCambiar: (e: Evento) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const actuales = e.etiquetas ?? [];
  const poner = (et: string) => {
    const limpia = et.trim().toLowerCase();
    if (!limpia) return;
    const nuevas = actuales.includes(limpia)
      ? actuales.filter((x) => x !== limpia)
      : [...actuales, limpia];
    const { etiquetas: _e, ...resto } = e;
    void _e;
    alCambiar(nuevas.length ? { ...resto, etiquetas: nuevas } : resto);
  };
  return (
    <div className="flex w-full flex-wrap items-center gap-1">
      {actuales.map((et) => (
        <button
          key={et}
          type="button"
          onClick={() => poner(et)}
          title="Quitar etiqueta"
          className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[12px] text-sky-100 ring-1 ring-sky-400/30"
        >
          {et} ×
        </button>
      ))}
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-label={`Etiquetar ${describirEvento(e)}`}
        className="rounded-full bg-white/8 px-2 py-0.5 text-[12px] text-white/70 hover:bg-white/14"
      >
        + etiqueta
      </button>
      {abierto && (
        <div className="flex w-full flex-wrap items-center gap-1 pt-1">
          {ETIQUETAS_RAPIDAS.filter((x) => !actuales.includes(x)).map((et) => (
            <button
              key={et}
              type="button"
              onClick={() => poner(et)}
              className="rounded-full bg-white/8 px-2 py-1 text-[12px] hover:bg-white/14"
            >
              {et}
            </button>
          ))}
          <form
            className="flex gap-1"
            onSubmit={(ev) => {
              ev.preventDefault();
              poner(texto);
              setTexto("");
            }}
          >
            <input
              value={texto}
              onChange={(ev) => setTexto(ev.target.value)}
              placeholder="Otra…"
              aria-label="Nueva etiqueta"
              className="h-8 w-32 rounded-lg bg-white/10 px-2 text-[13px] text-white"
            />
          </form>
        </div>
      )}
    </div>
  );
}

/** Lista de jugadas con «Ver» y «Guardar clip» (y opcionalmente borrar y etiquetar). */
export function ListaJugadas({
  partido,
  jugadas,
  alBorrar,
  alCambiar,
  maximo,
  carpeta,
}: {
  partido: Partido;
  jugadas: readonly Evento[];
  alBorrar?: (id: string) => void;
  alCambiar?: (e: Evento) => void;
  maximo?: number;
  carpeta?: string;
}) {
  const { ver, guardarComoClips, ocupado, estado } = useAccionesJugadas(partido, carpeta);
  const visibles = maximo ? jugadas.slice(0, maximo) : jugadas;
  return (
    <div className="flex flex-col gap-2">
      {jugadas.length > 1 && (
        <Boton
          variante="principal"
          className="self-start"
          disabled={ocupado}
          onClick={() => void guardarComoClips(jugadas)}
        >
          Guardar las {jugadas.length} como clips
        </Boton>
      )}
      {estado}
      <ul className="flex flex-col gap-1.5">
        {visibles.map((e) => (
          <li
            key={e.id}
            className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 px-3 py-2"
          >
            <span className="min-w-0 flex-1 text-[15px]">
              {e.fuente === "ia" && (
                <span className="mr-1.5 rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200">
                  IA
                </span>
              )}
              {describirEvento(e)}
            </span>
            <Boton variante="normal" onClick={() => ver(e)}>
              Ver
            </Boton>
            <Boton
              variante="fantasma"
              disabled={ocupado}
              onClick={() => void guardarComoClips([e])}
            >
              {jugadas.length === 1 ? "Guardar como clip" : "Guardar clip"}
            </Boton>
            {alBorrar && (
              <button
                type="button"
                aria-label={`Borrar ${describirEvento(e)}`}
                onClick={() => alBorrar(e.id)}
                className="grid h-10 w-10 place-items-center rounded-lg text-white/60 hover:bg-white/10"
              >
                ×
              </button>
            )}
            {alCambiar && <Etiquetas e={e} alCambiar={alCambiar} />}
          </li>
        ))}
      </ul>
      {maximo && jugadas.length > maximo && (
        <p className="text-[13px] text-white/50">Y {jugadas.length - maximo} más.</p>
      )}
    </div>
  );
}
