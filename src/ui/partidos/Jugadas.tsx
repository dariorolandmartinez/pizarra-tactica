"use client";

import { useId, useState } from "react";
import { crearClip } from "@/core/clips/clip";
import { describirEvento } from "@/core/partidos/estadisticas";
import { filtrarJugadas, filtroVacio, interpretarBusqueda } from "@/core/partidos/buscar";
import { EVENTOS, type Evento, type Parte, type Partido } from "@/core/partidos/partido";
import { carpetaPorNombre, guardarClip } from "@/storage/clips";
import { tipoDeArchivo, useMedia } from "@/store/media";
import { useVideosPartido } from "@/store/videosPartido";
import { Boton } from "../Boton";
import { claseEntrada, fechaCorta } from "./comun";

/** Segundos antes y después de la jugada que entran en su clip. */
export const ANTES_S = 8;
export const DESPUES_S = 4;
const SIN_VIDEOS: Partial<Record<Parte, never>> = {};

const EJEMPLOS = [
  "pérdidas en campo propio",
  "recuperaciones en campo rival",
  "tiros en contra",
  "goles",
];

/** Buscador de jugadas, verlas en el vídeo y guardarlas como clips en la carpeta del partido. */
export function Jugadas({
  partido,
  eventos,
  alBorrar,
}: {
  partido: Partido;
  eventos: readonly Evento[];
  alBorrar: (id: string) => void;
}) {
  const [texto, setTexto] = useState("");
  const [progreso, setProgreso] = useState<{ hechos: number; total: number } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [parteSinVideo, setParteSinVideo] = useState<Parte | null>(null);
  const idEntrada = useId();
  const videosGuardados = useVideosPartido((s) => s.videos);
  const delPartido = useVideosPartido((s) => s.partidoId === partido.id);
  const videos = delPartido ? videosGuardados : SIN_VIDEOS;
  const fijarVideo = useVideosPartido((s) => s.fijar);
  const abrir = useMedia((s) => s.abrir);

  const filtro = interpretarBusqueda(texto);
  const lista = filtrarJugadas(eventos, filtro).filter(
    (e) => !EVENTOS[e.tipo].tipo.startsWith("posesion"),
  );
  const carpeta = `vs ${partido.rival} · ${fechaCorta(partido.fecha)}`;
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
    abrir(v.archivo, tramo(e));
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
        });
        await guardarClip(clip, blob, miniatura);
        setProgreso({ hechos: i + 1, total: conVideo.length });
      }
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

  return (
    <div className="flex flex-col gap-3" data-testid="jugadas">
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
      <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
        Buscar jugadas
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ej.: pérdidas en campo propio de la 2ª parte"
          className={claseEntrada}
        />
      </label>
      <div className="flex flex-wrap gap-1.5">
        {EJEMPLOS.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => setTexto(e)}
            className="rounded-full bg-white/6 px-3 py-1.5 text-[12px] text-white/75 hover:bg-white/12"
          >
            {e}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-[14px] text-white/60" data-testid="cuenta-jugadas">
          {lista.length} {lista.length === 1 ? "jugada" : "jugadas"}
          {!filtroVacio(filtro) && texto && " encontradas"}
        </p>
        {lista.length > 0 && (
          <Boton
            variante="principal"
            disabled={progreso !== null}
            onClick={() => void guardarComoClips(lista)}
          >
            Guardar {lista.length === 1 ? "como clip" : `las ${lista.length} como clips`}
          </Boton>
        )}
      </div>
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
      <ul className="flex flex-col gap-1.5">
        {lista.map((e) => (
          <li
            key={e.id}
            className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 px-3 py-2"
          >
            <span className="min-w-0 flex-1 text-[15px]">{describirEvento(e)}</span>
            <Boton variante="normal" onClick={() => ver(e)}>
              Ver
            </Boton>
            <Boton
              variante="fantasma"
              disabled={progreso !== null}
              onClick={() => void guardarComoClips([e])}
            >
              Guardar clip
            </Boton>
            <button
              type="button"
              aria-label={`Borrar ${describirEvento(e)}`}
              onClick={() => alBorrar(e.id)}
              className="grid h-10 w-10 place-items-center rounded-lg text-white/60 hover:bg-white/10"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <p className="text-[12px] text-white/45">
        Cada clip va de {ANTES_S} s antes a {DESPUES_S} s después de la jugada. «Ver» la abre en el
        visor con el inicio y el fin ya marcados, para dibujar y guardarla a tu gusto.
      </p>
    </div>
  );
}
