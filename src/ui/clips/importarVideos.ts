import { crearClip } from "@/core/clips/clip";
import { guardarClip } from "@/storage/clips";
import { tipoDeArchivo } from "@/store/media";

/**
 * Guarda varios vídeos ya recortados (p. ej. las jugadas que crea la app de XbotGo) como clips,
 * sin recortar ni recodificar: nombre del archivo, duración y miniatura.
 */
export async function importarVideos(
  archivos: readonly File[],
  destino: { carpetaId: string | null; partidoId?: string },
  alProgreso?: (hechos: number, total: number) => void,
): Promise<number> {
  const videos = archivos.filter((f) => tipoDeArchivo(f) === "video");
  const [{ miniaturaDeVideo }, mb] = await Promise.all([
    import("@/export/recortar"),
    import("mediabunny"),
  ]);
  let hechos = 0;
  for (const [i, f] of videos.entries()) {
    try {
      const input = new mb.Input({ source: new mb.BlobSource(f), formats: mb.ALL_FORMATS });
      const duracion = await input.computeDuration();
      const miniatura = await miniaturaDeVideo(f, Math.min(1, duracion / 2)).catch(() => null);
      const clip = crearClip({
        nombre: f.name.replace(/\.[^.]+$/, ""),
        carpetaId: destino.carpetaId,
        duracion,
        ancho: 0,
        alto: 0,
        origen: { archivo: f.name, inicio: 0, fin: duracion },
        paradas: [],
        ...(destino.partidoId ? { partidoId: destino.partidoId } : {}),
      });
      await guardarClip(clip, f, miniatura);
      hechos++;
    } catch {
      // Un archivo que no se pueda leer no para los demás.
    }
    alProgreso?.(i + 1, videos.length);
  }
  return hechos;
}
