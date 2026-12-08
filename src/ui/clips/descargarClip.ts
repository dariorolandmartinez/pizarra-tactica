import type { Clip } from "@/core/clips/clip";
import { aNombreDeArchivo, compartir, descargar, puedeCompartir } from "@/export/guardar";
import { videoDeClip } from "@/storage/clips";

/**
 * Descarga (o comparte en el móvil) el vídeo de un clip; con `conDibujos`, con los dibujos
 * pegados (la imagen se para en cada uno).
 */
export async function descargarClip(
  clip: Clip,
  conDibujos: boolean,
  alProgreso?: (fraccion: number) => void,
): Promise<"compartido" | "descargado" | "sin-video"> {
  let video = await videoDeClip(clip.id);
  if (!video) return "sin-video";
  if (conDibujos && clip.paradas.length > 0) {
    const { exportarClipConDibujos } = await import("@/export/clipConDibujos");
    video = await exportarClipConDibujos(video, clip.paradas, alProgreso);
  }
  const archivo = new File([video], `${aNombreDeArchivo(clip.nombre, "clip")}.mp4`, {
    type: "video/mp4",
  });
  if (window.matchMedia("(pointer: coarse)").matches && puedeCompartir(archivo)) {
    try {
      await compartir(archivo);
      return "compartido";
    } catch {
      // Si no se puede compartir, se descarga.
    }
  }
  descargar(archivo, archivo.name);
  return "descargado";
}
