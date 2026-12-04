/** Lienzo fuera de pantalla: OffscreenCanvas si existe, si no un <canvas> sin insertar. */
export type Lienzo = OffscreenCanvas | HTMLCanvasElement;

export function crearLienzo(ancho: number, alto: number): Lienzo {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(ancho, alto);
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  return c;
}

export function contexto2D(
  lienzo: Lienzo,
): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D {
  const ctx = lienzo.getContext("2d", { alpha: false }) as
    CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw new Error("No se pudo crear un contexto 2D");
  return ctx;
}
