import { errorDeCancelacion, type OpcionesExportacion, type ResultadoExportacion } from "./tipos";

/** Tipos que se prueban en orden: MP4 (H.264) primero, WebM como último recurso. */
export const TIPOS_MEDIARECORDER = [
  "video/mp4;codecs=avc1.42E01F",
  "video/mp4;codecs=avc1",
  "video/mp4",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
] as const;

const BITRATE = 5_000_000;

export function hayMediaRecorder(): boolean {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    "captureStream" in HTMLCanvasElement.prototype
  );
}

export function tiposMediaRecorderAdmitidos(): { tipo: string; soportado: boolean }[] {
  if (typeof MediaRecorder === "undefined") return [];
  return TIPOS_MEDIARECORDER.map((tipo) => ({
    tipo,
    soportado: MediaRecorder.isTypeSupported(tipo),
  }));
}

/**
 * Plan B: graba en tiempo real un <canvas> con MediaRecorder. Tarda lo mismo que dura el vídeo
 * y no es determinista (depende de la fluidez del dispositivo), pero funciona sin WebCodecs.
 */
export async function exportarConMediaRecorder(
  op: OpcionesExportacion,
): Promise<ResultadoExportacion> {
  const inicio = performance.now();
  const ANCHO = op.resolucionPlanB?.ancho ?? 1280;
  const ALTO = op.resolucionPlanB?.alto ?? 720;
  const mime = TIPOS_MEDIARECORDER.find((t) => MediaRecorder.isTypeSupported(t));
  if (!mime) throw new Error("MediaRecorder no admite MP4 ni WebM en este navegador");

  const canvas = document.createElement("canvas");
  canvas.width = ANCHO;
  canvas.height = ALTO;
  Object.assign(canvas.style, {
    position: "fixed",
    left: "0",
    top: "0",
    width: "2px",
    height: "2px",
    opacity: "0",
    pointerEvents: "none",
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("No se pudo crear un contexto 2D");

  op.pintar(ctx, 0, ANCHO, ALTO);
  const stream = canvas.captureStream(op.fps);
  const grabador = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: BITRATE });
  const trozos: Blob[] = [];
  grabador.ondataavailable = (e) => {
    if (e.data.size > 0) trozos.push(e.data);
  };
  const detenido = new Promise<void>((resolve, reject) => {
    grabador.onstop = () => resolve();
    grabador.onerror = () => reject(new Error("MediaRecorder falló durante la grabación"));
  });

  let fotogramas = 0;
  try {
    grabador.start(250);
    const t0 = performance.now();
    await new Promise<void>((resolve, reject) => {
      const paso = (ahora: number) => {
        if (op.signal?.aborted) {
          reject(errorDeCancelacion());
          return;
        }
        const t = Math.min((ahora - t0) / 1000, op.duracionS);
        op.pintar(ctx, t, ANCHO, ALTO);
        fotogramas += 1;
        op.alProgresar?.(t / op.duracionS);
        if (t >= op.duracionS) resolve();
        else requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    });
    grabador.stop();
    await detenido;
  } finally {
    if (grabador.state !== "inactive") grabador.stop();
    stream.getTracks().forEach((t) => t.stop());
    canvas.remove();
  }

  const tipoReal = grabador.mimeType || mime;
  const extension = tipoReal.startsWith("video/mp4") ? "mp4" : "webm";
  const tiempoMs = performance.now() - inicio;
  return {
    blob: new Blob(trozos, { type: tipoReal }),
    mime: tipoReal,
    extension,
    metodo: "MediaRecorder",
    descripcionConfig: `${tipoReal} · ${ANCHO}×${ALTO} · ${op.fps} fps pedidos · ${BITRATE / 1_000_000} Mbit/s`,
    ancho: ANCHO,
    alto: ALTO,
    fps: op.fps,
    fotogramas,
    duracionS: op.duracionS,
    tiempoMs,
    avisos: [
      `Grabación en tiempo real: ${fotogramas} fotogramas dibujados (${(fotogramas / op.duracionS).toFixed(1)} fps reales).`,
    ],
  };
}
