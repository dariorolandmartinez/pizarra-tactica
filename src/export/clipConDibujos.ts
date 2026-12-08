import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  getFirstEncodableVideoCodec,
} from "mediabunny";
import { paradaDeFotograma, type Parada } from "@/core/clips/clip";
import { factorAnotacion } from "@/core/geometry/anotaciones";
import { contexto2D, crearLienzo } from "@/render/lienzo";
import { pintarAnotacion } from "@/render/pintarAnotaciones";

/** Segundos que se queda parada la imagen con los dibujos. */
export const CONGELADO_S = 3;
const LADO_MAXIMO = 1920;
const PASO_CONGELADO = 1 / 15;

const par = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/**
 * Vídeo MP4 del clip con los dibujos pegados: se reproduce normal y en cada momento con dibujos
 * la imagen se para {@link CONGELADO_S} segundos mostrándolos. Sin sonido (el sonido no casaría
 * con las paradas). Recodifica en H.264 hasta 1920 px de lado.
 */
export async function exportarClipConDibujos(
  video: Blob,
  paradas: readonly Parada[],
  alProgreso?: (fraccion: number) => void,
): Promise<Blob> {
  const input = new Input({ source: new BlobSource(video), formats: ALL_FORMATS });
  const pista = await input.getPrimaryVideoTrack();
  if (!pista) throw new Error("El clip no tiene vídeo");
  const duracion = await input.computeDuration();
  const escala = Math.min(1, LADO_MAXIMO / Math.max(pista.displayWidth, pista.displayHeight));
  const w = par(pista.displayWidth * escala);
  const h = par(pista.displayHeight * escala);

  const codec = await getFirstEncodableVideoCodec(["avc"], { width: w, height: h });
  if (!codec) throw new Error("Este navegador no puede crear vídeo MP4");

  const lienzo = crearLienzo(w, h);
  const ctx = contexto2D(lienzo);
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const fuente = new CanvasSource(lienzo, { codec, bitrate: QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(fuente, { frameRate: 30 });
  await output.start();

  const sink = new CanvasSink(pista, { width: w, height: h, fit: "contain" });
  const r = { x: 0, y: 0, ancho: w, alto: h };
  const factor = factorAnotacion(r);
  const usadas = new Set<Parada>();
  let base: number | null = null;
  let extra = 0;

  for await (const f of sink.canvases(0)) {
    base ??= Math.max(0, f.timestamp);
    const t = f.timestamp - base + extra;
    ctx.drawImage(f.canvas, 0, 0, w, h);
    await fuente.add(t, f.duration);
    const parada = paradaDeFotograma(paradas, f.timestamp, f.timestamp + f.duration, usadas);
    if (parada) {
      usadas.add(parada);
      for (const a of parada.anotaciones) pintarAnotacion(ctx, a, r, factor);
      const n = Math.round(CONGELADO_S / PASO_CONGELADO);
      for (let k = 0; k < n; k++) {
        await fuente.add(t + f.duration + k * PASO_CONGELADO, PASO_CONGELADO);
      }
      extra += CONGELADO_S;
    }
    if (duracion > 0) alProgreso?.(Math.min(1, f.timestamp / duracion));
  }
  fuente.close();
  await output.finalize();
  if (!target.buffer) throw new Error("No se pudo crear el vídeo");
  return new Blob([target.buffer], { type: "video/mp4" });
}
