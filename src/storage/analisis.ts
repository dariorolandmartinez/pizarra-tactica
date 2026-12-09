import type { AnalisisGuardado } from "@/core/analista/guardado";
import { anotarBorrado, bd } from "./db";

/** Análisis del Analista IA guardados en cada partido. */

export async function guardarAnalisis(a: AnalisisGuardado): Promise<void> {
  await bd().analisis.put(a);
}

export async function analisisDe(partidoId: string): Promise<AnalisisGuardado[]> {
  const lista = await bd().analisis.where("partidoId").equals(partidoId).toArray();
  return lista.sort((a, b) => b.creado - a.creado);
}

export async function todosLosAnalisis(): Promise<AnalisisGuardado[]> {
  return bd().analisis.toArray();
}

export async function borrarAnalisis(id: string): Promise<void> {
  void anotarBorrado("analisis", id);
  await bd().analisis.delete(id);
}
