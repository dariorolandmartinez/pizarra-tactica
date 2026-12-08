import type { PintorDeFotograma } from "@/render/pintorEscena";

export type MetodoExportacion = "WebCodecs + Mediabunny" | "MediaRecorder";

export interface OpcionesExportacion {
  readonly duracionS: number;
  readonly fps: number;
  readonly pintar: PintorDeFotograma;
  readonly alProgresar?: (fraccion: number) => void;
  readonly signal?: AbortSignal;
  /** Tamaño del lienzo si hay que grabar con MediaRecorder (plan B). */
  readonly resolucionPlanB?: { readonly ancho: number; readonly alto: number };
}

export interface ResultadoExportacion {
  readonly blob: Blob;
  readonly mime: string;
  readonly extension: "mp4" | "webm";
  readonly metodo: MetodoExportacion;
  /** Texto legible: códec, perfil, resolución, fps, bitrate y aceleración. */
  readonly descripcionConfig: string;
  readonly ancho: number;
  readonly alto: number;
  readonly fps: number;
  readonly fotogramas: number;
  readonly duracionS: number;
  readonly tiempoMs: number;
  readonly avisos: readonly string[];
}

export function errorDeCancelacion(): DOMException {
  return new DOMException("Exportación cancelada", "AbortError");
}

export function esCancelacion(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}

export function mensajeDeError(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  return String(e);
}
