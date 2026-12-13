import { agruparMomentos, tramoDeMomento } from "@/core/partidos/momentos";
import type { Evento } from "@/core/partidos/partido";
import { guardarVideoJugada } from "@/storage/partidos";
import { tramoDeParte, type VideoParte } from "@/store/videosPartido";

/** Las jugadas que tienen clip (las de posesión solo sirven para las estadísticas). */
export const esJugada = (e: Evento) => !e.tipo.startsWith("posesion") && e.tipo !== "cambio";

/**
 * Recorta y guarda el clip de cada jugada copiando el vídeo sin recodificar. Las jugadas del mismo
 * momento (seguidas, ≤ 6 s) comparten un solo clip (desde 8 s antes de la primera hasta 4 s
 * después de la última). Así «Ver» y «Guardar como clip» funcionan aunque el vídeo del partido ya
 * no esté elegido. Un momento que no se pueda recortar no para los demás.
 */
export async function recortarJugadas(
  videoParte: VideoParte,
  partidoId: string,
  jugadas: readonly Evento[],
  opciones: { alProgreso?: (hechos: number, total: number) => void; senal?: AbortSignal } = {},
): Promise<number> {
  const { recortarVideo, miniaturaDeVideo } = await import("@/export/recortar");
  const momentos = agruparMomentos(jugadas);
  let guardadas = 0;
  for (const [i, m] of momentos.entries()) {
    if (opciones.senal?.aborted) throw new DOMException("Cancelado", "AbortError");
    const tramo = tramoDeMomento(m, videoParte.duracion || undefined);
    // Si la parte está en varios vídeos, el clip sale del vídeo donde está la jugada.
    const { archivo, inicio, fin, desde } = tramoDeParte(
      videoParte,
      tramo.inicio,
      tramo.fin,
      m[0]!.t,
    );
    try {
      const video = await recortarVideo(archivo, inicio, fin);
      const miniatura = await miniaturaDeVideo(archivo, m[0]!.t - desde).catch(() => null);
      for (const e of m) await guardarVideoJugada(e.id, partidoId, video, miniatura);
      guardadas += m.length;
    } catch {
      // Sigue con el siguiente.
    }
    opciones.alProgreso?.(i + 1, momentos.length);
  }
  return guardadas;
}
