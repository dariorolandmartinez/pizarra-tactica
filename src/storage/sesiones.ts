import type { Sesion } from "@/core/sesiones/sesion";
import { anotarBorrado, bd } from "./db";

/** Sesiones de entrenamiento, de la más próxima/reciente a la más antigua. */
export async function listarSesiones(): Promise<Sesion[]> {
  return (await bd().sesiones.orderBy("fecha").reverse().toArray()) as Sesion[];
}

export async function cargarSesion(id: string): Promise<Sesion | null> {
  return ((await bd().sesiones.get(id)) as Sesion | undefined) ?? null;
}

export async function guardarSesion(s: Sesion): Promise<void> {
  await bd().sesiones.put(s);
}

export async function borrarSesion(id: string): Promise<void> {
  void anotarBorrado("sesiones", id);
  await bd().sesiones.delete(id);
}
