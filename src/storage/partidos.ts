import type { Evento, Partido } from "@/core/partidos/partido";
import { anotarBorrado, bd } from "./db";

/** Partidos y jugadas etiquetadas, guardados en este dispositivo. */

export async function listarPartidos(): Promise<Partido[]> {
  return (await bd().partidos.orderBy("fecha").toArray()).reverse();
}

export async function cargarPartido(id: string): Promise<Partido | null> {
  return (await bd().partidos.get(id)) ?? null;
}

export async function guardarPartido(p: Partido): Promise<void> {
  await bd().partidos.put(p);
}

export async function borrarPartido(id: string): Promise<void> {
  void anotarBorrado("partidos", id);
  const b = bd();
  await b.transaction("rw", [b.partidos, b.eventos, b.videosJugada, b.vision], async () => {
    await b.eventos.where("partidoId").equals(id).delete();
    await b.videosJugada.where("partidoId").equals(id).delete();
    await b.vision.where("partidoId").equals(id).delete();
    await b.partidos.delete(id);
  });
}

/**
 * Empezar de cero: borra todos los partidos con sus jugadas, sus clips de jugada, lo visto por la
 * IA y los análisis guardados. Los clips de «Clips y patrones» se quedan.
 */
export async function borrarTodosLosPartidos(): Promise<void> {
  const b = bd();
  const ids = (await b.partidos.toCollection().primaryKeys()) as string[];
  const analisis = (await b.analisis.toCollection().primaryKeys()) as string[];
  await anotarBorrado("partidos", ...ids);
  await anotarBorrado("analisis", ...analisis);
  await b.transaction(
    "rw",
    [b.partidos, b.eventos, b.videosJugada, b.vision, b.analisis],
    async () => {
      await b.eventos.clear();
      await b.videosJugada.clear();
      await b.vision.clear();
      await b.analisis.clear();
      await b.partidos.clear();
    },
  );
}

export async function eventosDe(partidoId: string): Promise<Evento[]> {
  const ev = await bd().eventos.where("partidoId").equals(partidoId).toArray();
  return ev.sort((a, b) => a.parte - b.parte || a.t - b.t);
}

export async function todosLosEventos(): Promise<Evento[]> {
  return bd().eventos.toArray();
}

export async function guardarEvento(e: Evento): Promise<void> {
  await bd().eventos.put(e);
}

/** Sustituye las jugadas que sacó la IA en esa parte por las nuevas. */
export async function reemplazarEventosIA(
  partidoId: string,
  parte: 1 | 2,
  nuevos: readonly Evento[],
): Promise<void> {
  const b = bd();
  let borradas: string[] = [];
  await b.transaction("rw", b.eventos, b.videosJugada, async () => {
    const viejas = await b.eventos
      .where("partidoId")
      .equals(partidoId)
      .filter((e) => e.parte === parte && e.fuente === "ia")
      .primaryKeys();
    // Las que siguen (mismo id tras fusionar) conservan su clip recortado.
    const siguen = new Set(nuevos.map((e) => e.id));
    const quitar = viejas.filter((id) => !siguen.has(id));
    await b.eventos.bulkDelete(quitar);
    await b.videosJugada.bulkDelete(quitar);
    await b.eventos.bulkPut([...nuevos]);
    borradas = quitar;
  });
  await anotarBorrado("eventos", ...borradas);
}

export async function borrarEvento(id: string): Promise<void> {
  void anotarBorrado("eventos", id);
  const b = bd();
  await b.transaction("rw", b.eventos, b.videosJugada, async () => {
    await b.eventos.delete(id);
    await b.videosJugada.delete(id);
  });
}

/**
 * Vídeo recortado de una jugada (lo guarda la IA al analizar, o al marcarla con el vídeo). Si la
 * jugada se borró mientras se recortaba, no se guarda.
 */
export async function guardarVideoJugada(
  id: string,
  partidoId: string,
  video: Blob,
  miniatura: Blob | null,
): Promise<void> {
  const b = bd();
  await b.transaction("rw", b.eventos, b.videosJugada, async () => {
    if (!(await b.eventos.get(id))) return;
    await b.videosJugada.put({ id, partidoId, video, miniatura });
  });
}

export async function videoDeJugada(
  id: string,
): Promise<{ video: Blob; miniatura: Blob | null } | null> {
  const r = await bd().videosJugada.get(id);
  return r ? { video: r.video, miniatura: r.miniatura } : null;
}

/** Miniaturas de las jugadas de un partido que tienen su vídeo recortado (id → imagen o null). */
export async function jugadasConVideo(partidoId: string): Promise<Map<string, Blob | null>> {
  const regs = await bd().videosJugada.where("partidoId").equals(partidoId).toArray();
  return new Map(regs.map((r) => [r.id, r.miniatura]));
}

/** Ids de las jugadas del partido que ya tienen su clip recortado. */
export async function idsConVideo(partidoId: string): Promise<Set<string>> {
  const ids = await bd().videosJugada.where("partidoId").equals(partidoId).primaryKeys();
  return new Set(ids);
}
