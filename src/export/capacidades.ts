/** Detección de capacidades sin cargar Mediabunny (que se descarga solo al exportar). */
export function hayWebCodecs(): boolean {
  return typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";
}
