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

export async function borrarEvento(id: string): Promise<void> {
  await bd().eventos.delete(id);
}
