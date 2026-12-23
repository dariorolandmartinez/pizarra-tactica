import type { Plantilla, TipoPlantilla } from "@/core/model/plantillas";
import { anotarBorrado, bd } from "./db";

/** Plantillas guardadas (sistemas y jugadas), de la más reciente a la más antigua. */
export async function listarPlantillas(tipo?: TipoPlantilla): Promise<Plantilla[]> {
  const todas = await bd().plantillas.orderBy("actualizado").reverse().toArray();
  return tipo ? todas.filter((p) => p.tipo === tipo) : todas;
}

export async function guardarPlantilla(p: Plantilla): Promise<void> {
  await bd().plantillas.put(p);
}

export async function renombrarPlantilla(id: string, nombre: string): Promise<void> {
  await bd().plantillas.update(id, { nombre: nombre.trim() || "Sin nombre" });
}

export async function borrarPlantilla(id: string): Promise<void> {
  void anotarBorrado("plantillas", id);
  await bd().plantillas.delete(id);
}
