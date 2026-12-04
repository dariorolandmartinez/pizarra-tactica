import {
  BufferTarget,
  EncodedPacket,
  EncodedVideoPacketSource,
  Mp4OutputFormat,
  Output,
} from "mediabunny";
import { numeroDeFotogramas, tiempoDeFotograma } from "@/core/engine/estadoEn";
import { contexto2D, crearLienzo } from "@/render/lienzo";
import { configEncoder, describirCandidato, type CandidatoH264 } from "./configuracion";
import { errorDeCancelacion, type OpcionesExportacion, type ResultadoExportacion } from "./tipos";

const MAX_COLA = 4;
const CEDER_CADA = 6;

function esperarCola(encoder: VideoEncoder): Promise<void> {
  return new Promise((resolve) => {
    const listo = () => {
      clearTimeout(t);
      encoder.removeEventListener("dequeue", listo);
      resolve();
    };
    const t = setTimeout(listo, 30);
    encoder.addEventListener("dequeue", listo);
  });
}

const ceder = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Plan A: render determinista fotograma a fotograma en un lienzo fuera de pantalla,
 * codificado con VideoEncoder (H.264) y empaquetado en MP4 con Mediabunny.
 */
export async function exportarConWebCodecs(
  candidato: CandidatoH264,
  op: OpcionesExportacion,
): Promise<ResultadoExportacion> {
  const inicio = performance.now();
  const { ancho, alto } = candidato;
  const { fps } = op;
  const total = numeroDeFotogramas(op.duracionS, fps);
  const lienzo = crearLienzo(ancho, alto);
  const ctx = contexto2D(lienzo);

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new BufferTarget(),
  });
  const fuente = new EncodedVideoPacketSource("avc");
  output.addVideoTrack(fuente, { frameRate: fps });
  await output.start();

  let errorCodificador: unknown = null;
  let cadena: Promise<void> = Promise.resolve();
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const paquete = EncodedPacket.fromEncodedChunk(chunk);
      cadena = cadena.then(() => fuente.add(paquete, meta));
    },
    error: (e) => {
      errorCodificador = e;
    },
  });

  try {
    encoder.configure(configEncoder(candidato, fps));
    const duracionFotogramaUs = Math.round(1_000_000 / fps);
    const fotogramasClave = fps * 2;

    for (let i = 0; i < total; i++) {
      if (op.signal?.aborted) throw errorDeCancelacion();
      if (errorCodificador) throw errorCodificador;

      op.pintar(ctx, tiempoDeFotograma(i, fps), ancho, alto);
      const frame = new VideoFrame(lienzo, {
        timestamp: Math.round(tiempoDeFotograma(i, fps) * 1_000_000),
        duration: duracionFotogramaUs,
      });
      try {
        encoder.encode(frame, { keyFrame: i % fotogramasClave === 0 });
      } finally {
        frame.close();
      }

      while (encoder.encodeQueueSize > MAX_COLA) await esperarCola(encoder);
      if (i % CEDER_CADA === 0) {
        op.alProgresar?.(i / total);
        await ceder();
      }
    }

    await encoder.flush();
    await cadena;
    if (errorCodificador) throw errorCodificador;
    encoder.close();
    await output.finalize();
  } catch (e) {
    if (encoder.state !== "closed") encoder.close();
    if (output.state !== "finalized" && output.state !== "canceled") await output.cancel();
    throw e;
  }

  const buffer = output.target.buffer;
  if (!buffer) throw new Error("Mediabunny no devolvió datos");
  op.alProgresar?.(1);
  const mime = "video/mp4";
  return {
    blob: new Blob([buffer], { type: mime }),
    mime,
    extension: "mp4",
    metodo: "WebCodecs + Mediabunny",
    descripcionConfig: describirCandidato(candidato, fps),
    ancho,
    alto,
    fps,
    fotogramas: total,
    duracionS: total / fps,
    tiempoMs: performance.now() - inicio,
    avisos: [],
  };
}
