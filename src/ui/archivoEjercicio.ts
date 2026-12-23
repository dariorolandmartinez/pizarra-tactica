import { archivoDeEjercicio, leerArchivoEjercicio } from "@/core/model/plantillas";
import type { Pizarra } from "@/core/model/pizarra";
import { aNombreDeArchivo, compartir, descargar, puedeCompartir } from "@/export/guardar";
import { crearMiniatura } from "@/render/miniatura";
import { guardarMiniatura, importarEjercicio } from "@/storage/db";

/**
 * Pasar un ejercicio a otro entrenador: un archivo «.pizarra». En pantallas táctiles se abre
 * «Compartir» (WhatsApp…); si no, se descarga. Devuelve el aviso para enseñar (o null).
 */
export async function exportarEjercicio(doc: Pizarra): Promise<string | null> {
  const nombre = `${aNombreDeArchivo(doc.nombre, "ejercicio")}.pizarra`;
  const archivo = new File([archivoDeEjercicio(doc, Date.now())], nombre, {
    type: "application/json",
  });
  if (window.matchMedia("(pointer: coarse)").matches && puedeCompartir(archivo)) {
    const r = await compartir(archivo).catch(() => "cancelado" as const);
    return r === "compartido" ? null : null;
  }
  descargar(archivo, nombre);
  return `Guardado en «${nombre}». Pásaselo a quien quieras; lo abre con «Importar».`;
}

/** Importa un ejercicio de un archivo: siempre entra como nuevo, nunca pisa uno tuyo. */
export async function importarArchivoEjercicio(f: File): Promise<Pizarra | null> {
  const doc = leerArchivoEjercicio(await f.text());
  if (!doc) return null;
  const nuevo = await importarEjercicio(doc);
  const mini = await crearMiniatura(nuevo).catch(() => null);
  if (mini) await guardarMiniatura(nuevo.id, mini);
  return nuevo;
}
