import { tramoDeJugada } from "@/core/clips/clip";
import type { Evento } from "@/core/partidos/partido";
import { guardarVideoJugada } from "@/storage/partidos";

/** Las jugadas que tienen clip (las de posesión solo sirven para las estadísticas). */
export const esJugada = (e: Evento) => !e.tipo.startsWith("posesion") && e.tipo !== "cambio";

/**
 * Recorta y guarda el clip de cada jugada (8 s antes y 4 s después), copiando el vídeo sin
 * recodificar. Así «Ver» y «Guardar como clip» funcionan aunque el vídeo del partido ya no esté
 * elegido. Una jugada que no se pueda recortar no para las demás.
 */
export async function recortarJugadas(
  archivo: Blob,
  partidoId: string,
  jugadas: readonly Evento[],
  duracion: number | null | undefined,
  opciones: { alProgreso?: (hechos: number, total: number) => void; senal?: AbortSignal } = {},
): Promise<number> {
  const { recortarVideo, miniaturaDeVideo } = await import("@/export/recortar");
  let guardadas = 0;
  for (const [i, e] of jugadas.entries()) {
    if (opciones.senal?.aborted) throw new DOMException("Cancelado", "AbortError");
    const { inicio, fin } = tramoDeJugada(e.t, duracion);
    try {
      const video = await recortarVideo(archivo, inicio, fin);
      const miniatura = await miniaturaDeVideo(archivo, e.t).catch(() => null);
      await guardarVideoJugada(e.id, partidoId, video, miniatura);
      guardadas++;
    } catch {
      // Sigue con la siguiente.
    }
    opciones.alProgreso?.(i + 1, jugadas.length);
  }
  return guardadas;
}
