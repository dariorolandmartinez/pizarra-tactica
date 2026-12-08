import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
} from "mediabunny";

/**
 * Recorta un tramo de un vídeo y lo devuelve como MP4. Siempre que se puede copia el vídeo tal
 * cual (sin recodificar: rápido y sin perder calidad); el tramo puede empezar un poco antes, en el
 * fotograma clave anterior. Lee el archivo a trozos, así que vale para un partido entero.
 */
export async function recortarVideo(
  archivo: Blob,
  inicio: number,
  fin: number,
  alProgreso?: (fraccion: number) => void,
): Promise<Blob> {
  const input = new Input({ source: new BlobSource(archivo), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const conversion = await Conversion.init({
    input,
    output,
    trim: { start: inicio, end: fin },
    showWarnings: false,
  });
  if (!conversion.isValid) {
    throw new Error("Este vídeo no se puede recortar en este navegador");
  }
  if (alProgreso) conversion.onProgress = (p) => alProgreso(p);
  await conversion.execute();
  if (!target.buffer) throw new Error("No se pudo crear el clip");
  return new Blob([target.buffer], { type: "video/mp4" });
}

/** Fotograma del vídeo en el instante t como imagen pequeña (miniatura de un clip). */
export async function miniaturaDeVideo(archivo: Blob, t: number): Promise<Blob | null> {
  const input = new Input({ source: new BlobSource(archivo), formats: ALL_FORMATS });
  const pista = await input.getPrimaryVideoTrack();
  if (!pista) return null;
  const sink = new CanvasSink(pista, { width: 480, fit: "contain" });
  const f = await sink.getCanvas(t);
  if (!f) return null;
  const c = f.canvas;
  if ("convertToBlob" in c) return c.convertToBlob({ type: "image/jpeg", quality: 0.8 });
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.8));
}
