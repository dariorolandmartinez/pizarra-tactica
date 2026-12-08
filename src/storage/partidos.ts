import type { Evento, Partido } from "@/core/partidos/partido";
import { bd } from "./db";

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
  const b = bd();
  await b.transaction("rw", b.partidos, b.eventos, async () => {
    await b.eventos.where("partidoId").equals(id).delete();
    await b.partidos.delete(id);
  });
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
  await b.transaction("rw", b.eventos, async () => {
    await b.eventos
      .where("partidoId")
      .equals(partidoId)
      .filter((e) => e.parte === parte && e.fuente === "ia")
      .delete();
    await b.eventos.bulkPut([...nuevos]);
  });
}

export async function borrarEvento(id: string): Promise<void> {
  await bd().eventos.delete(id);
}
