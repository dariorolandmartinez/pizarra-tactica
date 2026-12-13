"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ANTES_S, crearClip, DESPUES_S } from "@/core/clips/clip";
import { describirEvento } from "@/core/partidos/estadisticas";
import { agruparMomentos, describirMomento, tramoDeMomento } from "@/core/partidos/momentos";
import type { Evento, Parte, Partido, Zona } from "@/core/partidos/partido";
import { carpetaPorNombre, guardarClip } from "@/storage/clips";
import { jugadasConVideo, videoDeJugada } from "@/storage/partidos";
import { useCambiosPartido } from "@/store/cambiosPartido";
import { tipoDeArchivo, useMedia } from "@/store/media";
import { tramoDeParte, useVideosPartido, type VideoParte } from "@/store/videosPartido";
import { Boton } from "../Boton";
import { fechaCorta } from "./comun";

export { ANTES_S, DESPUES_S };
const SIN_VIDEOS: Partial<Record<Parte, VideoParte>> = {};

/**
 * Ver una jugada y guardar jugadas como clips en la carpeta del partido (o en `carpetaClips`,
 * p. ej. «Salidas de balón · vs Maracena»). Si la jugada tiene su clip recortado (lo hace la IA al
 * analizar), se usa ese y no hace falta el vídeo del partido; si no, se recorta del vídeo de la
 * parte y, si falta, `estado` muestra cómo elegirlo.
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

  /** Ver un momento (o una jugada): su clip recortado o, si no hay, el tramo del vídeo. */
  const ver = async (momento: readonly Evento[]) => {
    const [e] = momento;
    if (!e) return;
    const recortado = await videoDeJugada(e.id);
    if (recortado) {
      const archivo = new File([recortado.video], `${describirMomento(momento)}.mp4`, {
        type: "video/mp4",
      });
      abrir(
        archivo,
        undefined,
        { partidoId: partido.id, carpeta },
        {
          reproducir: true,
          entero: true,
        },
      );
      return;
    }
    const v = videos[e.parte];
    if (!v) {
      setParteSinVideo(e.parte);
      return;
    }
    const tramo = tramoDeMomento(momento, v.duracion || duracion(e.parte));
    // Si la parte está en varios vídeos, se abre el de la jugada.
    const enArchivo = tramoDeParte(v, tramo.inicio, tramo.fin, e.t);
    abrir(
      enArchivo.archivo,
      { inicio: enArchivo.inicio, fin: enArchivo.fin },
      { partidoId: partido.id, carpeta },
      {
        reproducir: true,
      },
    );
  };

  /** Un clip por momento (las jugadas seguidas van juntas en el mismo clip). */
  const guardarComoClips = async (jugadas: readonly Evento[]) => {
    const momentos = agruparMomentos(jugadas);
    setAviso(null);
    setProgreso({ hechos: 0, total: momentos.length });
    let guardados = 0;
    let faltaVideo: Parte | null = null;
    try {
      const { recortarVideo, miniaturaDeVideo } = await import("@/export/recortar");
      const destino = await carpetaPorNombre(carpeta);
      for (const [i, m] of momentos.entries()) {
        const e = m[0]!;
        const { inicio, fin } = tramoDeMomento(m, duracion(e.parte));
        const recortado = await videoDeJugada(e.id);
        const videoParte = videos[e.parte];
        const enArchivo = videoParte ? tramoDeParte(videoParte, inicio, fin, e.t) : null;
        const archivo = enArchivo?.archivo;
        let blob: Blob;
        let miniatura: Blob | null;
        if (recortado) {
          blob = recortado.video;
          miniatura = recortado.miniatura;
        } else if (enArchivo) {
          blob = await recortarVideo(enArchivo.archivo, enArchivo.inicio, enArchivo.fin);
          miniatura = await miniaturaDeVideo(enArchivo.archivo, e.t - enArchivo.desde).catch(
            () => null,
          );
        } else {
          faltaVideo ??= e.parte;
          setProgreso({ hechos: i + 1, total: momentos.length });
          continue;
        }
        const clip = crearClip({
          nombre: `vs ${partido.rival} · ${describirMomento(m)}`,
          carpetaId: destino.id,
          duracion: fin - inicio,
          ancho: 0,
          alto: 0,
          origen: { archivo: archivo?.name ?? "jugada recortada por la IA", inicio, fin },
          paradas: [],
          partidoId: partido.id,
        });
        await guardarClip(clip, blob, miniatura);
        guardados++;
        setProgreso({ hechos: i + 1, total: momentos.length });
      }
      if (guardados > 0) useCambiosPartido.getState().avisar();
      if (faltaVideo && guardados === 0) {
        setParteSinVideo(faltaVideo);
      } else {
        setAviso(
          `${guardados} ${guardados === 1 ? "clip guardado" : "clips guardados"} en «${carpeta}»` +
            (faltaVideo ? ". Para el resto, elige el vídeo de su parte." : ""),
        );
        if (faltaVideo) setParteSinVideo(faltaVideo);
      }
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
        multiple
        className="hidden"
        onChange={(ev) => {
          const fs = [...(ev.target.files ?? [])].filter((f) => tipoDeArchivo(f) === "video");
          ev.target.value = "";
          if (fs.length && parteSinVideo) {
            void fijarVideo(partido.id, parteSinVideo, fs);
            setParteSinVideo(null);
          }
        }}
      />
      {parteSinVideo && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-amber-400/10 p-3 text-[14px] ring-1 ring-amber-300/25">
          <span className="mr-auto">
            Para ver o recortar, elige el vídeo de la {parteSinVideo}ª parte (si son varios
            archivos, elígelos todos a la vez).
          </span>
          <label
            htmlFor={idEntrada}
            className="inline-flex min-h-10 cursor-pointer items-center rounded-xl bg-amber-400 px-3 font-semibold text-white"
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
  // Campo en el que pasó (la IA no lo sabe: se marca con un toque al ver el clip).
  const ponerZona = (z: Zona) => {
    const { zona: _z, zonaAuto: _a, ...resto } = e;
    void _z;
    void _a;
    alCambiar(e.zona === z && !e.zonaAuto ? resto : { ...resto, zona: z });
  };
  return (
    <div className="flex w-full flex-wrap items-center gap-1">
      {(["propio", "rival"] as const).map((z) => (
        <button
          key={z}
          type="button"
          onClick={() => ponerZona(z)}
          aria-pressed={e.zona === z}
          aria-label={`${describirEvento(e)}: campo ${z}`}
          className={`rounded-full px-2 py-0.5 text-[12px] ${
            e.zona === z
              ? "bg-emerald-500/30 text-emerald-100 ring-1 ring-emerald-400/40"
              : "bg-white/8 text-white/70 hover:bg-white/14"
          }`}
        >
          Campo {z}
        </button>
      ))}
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
  // Las jugadas seguidas (mismo clip) se enseñan juntas, como un momento.
  const momentos = agruparMomentos(jugadas);
  const visibles = maximo ? momentos.slice(0, maximo) : momentos;
  const miniaturas = useMiniaturasJugadas(partido.id);
  return (
    <div className="flex flex-col gap-2">
      {momentos.length > 1 && (
        <Boton
          variante="principal"
          className="self-start"
          disabled={ocupado}
          onClick={() => void guardarComoClips(jugadas)}
        >
          Guardar las {momentos.length} como clips
        </Boton>
      )}
      {estado}
      <ul className="flex flex-col gap-1.5">
        {visibles.map((m) => {
          const e = m[0]!;
          return (
            <li
              key={e.id}
              className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 px-3 py-2"
              data-testid="momento"
            >
              {miniaturas.has(e.id) && (
                <button
                  type="button"
                  onClick={() => void ver(m)}
                  aria-label={`Ver el clip de ${describirMomento(m)}`}
                  className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-black sm:w-36"
                  data-testid="miniatura-jugada"
                >
                  {miniaturas.get(e.id) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={miniaturas.get(e.id)!}
                      alt=""
                      className="h-full w-full object-cover"
                      draggable={false}
                    />
                  )}
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-black/60 text-[14px]">
                      ▶
                    </span>
                  </span>
                </button>
              )}
              <span className="min-w-0 flex-1 text-[15px]">
                {m.some((x) => x.fuente === "ia") && (
                  <span className="mr-1.5 rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200">
                    IA
                  </span>
                )}
                {describirMomento(m)}
              </span>
              <Boton variante="normal" onClick={() => void ver(m)}>
                Ver
              </Boton>
              <Boton
                variante="fantasma"
                disabled={ocupado}
                onClick={() => void guardarComoClips(m)}
              >
                {momentos.length === 1 ? "Guardar como clip" : "Guardar clip"}
              </Boton>
              {m.length === 1 ? (
                <AccionesJugada e={e} alBorrar={alBorrar} alCambiar={alCambiar} />
              ) : (
                <ul className="flex w-full flex-col gap-1 border-t border-white/8 pt-1.5">
                  {m.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-1.5 text-[14px]">
                      <span className="min-w-0 flex-1 text-white/80">{describirEvento(x)}</span>
                      <AccionesJugada e={x} alBorrar={alBorrar} alCambiar={alCambiar} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {maximo && momentos.length > maximo && (
        <p className="text-[13px] text-white/50">Y {momentos.length - maximo} más.</p>
      )}
    </div>
  );
}

/** ✓ (está bien), × (borrar / está mal), campo y etiquetas de una jugada. */
function AccionesJugada({
  e,
  alBorrar,
  alCambiar,
}: {
  e: Evento;
  alBorrar?: ((id: string) => void) | undefined;
  alCambiar?: ((e: Evento) => void) | undefined;
}) {
  return (
    <>
      {alCambiar && e.fuente === "ia" && (
        <button
          type="button"
          aria-label={`${describirEvento(e)} está bien`}
          aria-pressed={e.revision === "bien"}
          title="Está bien (la IA aprende de esto)"
          onClick={() => {
            const { revision: _r, ...resto } = e;
            void _r;
            alCambiar(e.revision === "bien" ? resto : { ...resto, revision: "bien" });
          }}
          className={`grid h-10 w-10 place-items-center rounded-lg text-[18px] ${
            e.revision === "bien"
              ? "bg-emerald-500/30 text-emerald-100"
              : "text-white/60 hover:bg-white/10"
          }`}
        >
          ✓
        </button>
      )}
      {alBorrar && (
        <button
          type="button"
          aria-label={`Borrar ${describirEvento(e)}`}
          title={e.fuente === "ia" ? "Está mal: bórrala (la IA aprende de esto)" : "Borrar"}
          onClick={() => alBorrar(e.id)}
          className="grid h-10 w-10 place-items-center rounded-lg text-white/60 hover:bg-white/10"
        >
          ×
        </button>
      )}
      {alCambiar && <Etiquetas e={e} alCambiar={alCambiar} />}
    </>
  );
}

/** Miniaturas (URL) de las jugadas del partido que ya tienen su clip recortado. */
function useMiniaturasJugadas(partidoId: string): Map<string, string | null> {
  const version = useCambiosPartido((s) => s.version);
  const [mapa, setMapa] = useState<Map<string, string | null>>(new Map());
  useEffect(() => {
    let vivo = true;
    let urls: string[] = [];
    void jugadasConVideo(partidoId).then((m) => {
      if (!vivo) return;
      const nuevo = new Map<string, string | null>();
      for (const [id, img] of m) {
        const url = img ? URL.createObjectURL(img) : null;
        if (url) urls.push(url);
        nuevo.set(id, url);
      }
      setMapa(nuevo);
    });
    return () => {
      vivo = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls = [];
    };
  }, [partidoId, version]);
  return mapa;
}
