import type { Carpeta, Clip, Parada } from "@/core/clips/clip";
import { nuevoId } from "@/core/util/id";
import { anotarBorrado, bd, pedirAlmacenamientoPersistente } from "./db";

/** Clips y carpetas guardados en este dispositivo (IndexedDB). */

export async function listarCarpetas(): Promise<Carpeta[]> {
  return bd().carpetas.orderBy("creada").toArray();
}

export async function crearCarpeta(nombre: string): Promise<Carpeta> {
  const carpeta: Carpeta = {
    id: nuevoId(),
    nombre: nombre.trim() || "Carpeta sin nombre",
    creada: Date.now(),
  };
  await bd().carpetas.add(carpeta);
  return carpeta;
}

/** La carpeta con ese nombre (la crea si no existe): p. ej. la de un partido. */
export async function carpetaPorNombre(nombre: string): Promise<Carpeta> {
  const existente = await bd()
    .carpetas.filter((c) => c.nombre === nombre)
    .first();
  return existente ?? crearCarpeta(nombre);
}

export async function renombrarCarpeta(id: string, nombre: string): Promise<void> {
  await bd().carpetas.update(id, { nombre: nombre.trim() || "Carpeta sin nombre" });
}

/** Borra la carpeta; sus clips no se pierden, pasan a «Sin carpeta». */
export async function borrarCarpeta(id: string): Promise<void> {
  void anotarBorrado("carpetas", id);
  const b = bd();
  await b.transaction("rw", b.carpetas, b.clips, async () => {
    await b.clips.where("carpetaId").equals(id).modify({ carpetaId: null });
    await b.carpetas.delete(id);
  });
}

export async function listarClips(): Promise<Clip[]> {
  const clips = await bd().clips.orderBy("creado").toArray();
  return clips.reverse();
}

export async function clipsDePartido(partidoId: string): Promise<Clip[]> {
  const clips = await bd().clips.where("partidoId").equals(partidoId).toArray();
  return clips.sort((a, b) => b.creado - a.creado);
}

export async function guardarClip(clip: Clip, video: Blob, miniatura: Blob | null): Promise<void> {
  const b = bd();
  await b.transaction("rw", b.clips, b.videosClip, b.miniaturasClip, async () => {
    await b.clips.put(clip);
    await b.videosClip.put({ id: clip.id, datos: video });
    if (miniatura) await b.miniaturasClip.put({ id: clip.id, datos: miniatura });
  });
  // Que el navegador no borre los clips si se queda sin espacio.
  void pedirAlmacenamientoPersistente();
}

export async function videoDeClip(id: string): Promise<Blob | null> {
  return (await bd().videosClip.get(id))?.datos ?? null;
}

export async function miniaturasDeClips(): Promise<Map<string, Blob>> {
  const todas = await bd().miniaturasClip.toArray();
  return new Map(todas.map((m) => [m.id, m.datos]));
}

export async function actualizarClip(
  id: string,
  cambios: Partial<Pick<Clip, "nombre" | "carpetaId">> & { paradas?: readonly Parada[] },
): Promise<void> {
  await bd().clips.update(id, cambios as Partial<Clip>);
}

export async function borrarClip(id: string): Promise<void> {
  void anotarBorrado("clips", id);
  const b = bd();
  await b.transaction("rw", b.clips, b.videosClip, b.miniaturasClip, async () => {
    await b.clips.delete(id);
    await b.videosClip.delete(id);
    await b.miniaturasClip.delete(id);
  });
}

/** Empezar de cero: borra todos los clips (con su vídeo y miniatura) y todas las carpetas. */
export async function borrarTodosLosClips(): Promise<void> {
  const b = bd();
  const clips = (await b.clips.toCollection().primaryKeys()) as string[];
  const carpetas = (await b.carpetas.toCollection().primaryKeys()) as string[];
  await anotarBorrado("clips", ...clips);
  await anotarBorrado("carpetas", ...carpetas);
  await b.transaction("rw", [b.clips, b.videosClip, b.miniaturasClip, b.carpetas], async () => {
    await b.clips.clear();
    await b.videosClip.clear();
    await b.miniaturasClip.clear();
    await b.carpetas.clear();
  });
}
