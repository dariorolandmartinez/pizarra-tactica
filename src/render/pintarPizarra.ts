import {
  bordeDe,
  camaraEditor,
  rectVisible,
  type CamaraEditor,
  type OrientacionEfectiva,
} from "@/core/geometry/camaraEditor";
import { ELEMENTOS, enOrdenDeDibujo } from "@/core/model/elementos";
import { dimensiones, factorTamano, marcasDe, type Pizarra } from "@/core/model/pizarra";
import { contexto2D, crearLienzo, type Lienzo } from "./lienzo";
import { COLORES, pintarCampo, type Ctx2D } from "./pintores";
import { pintarElemento, pintarFlecha, pintarTexto } from "./pintoresPizarra";

/** Grados a sumar para que un elemento «derecho» no gire con el campo en vertical. */
export function compensacion(rotacionCamara: number, derecho: boolean): number {
  return derecho ? -rotacionCamara : 0;
}

function aplicarCamara(ctx: Ctx2D, c: CamaraEditor): void {
  ctx.setTransform(1, 0, 0, 1, c.x, c.y);
  ctx.rotate((c.rotacion * Math.PI) / 180);
  ctx.scale(c.escala, c.escala);
}

/** Pinta la pizarra completa (campo, flechas, elementos y textos) con una cámara dada. */
export function pintarPizarra(ctx: Ctx2D, doc: Pizarra, c: CamaraEditor): void {
  const factor = factorTamano(doc.campo);
  const s = c.escala;
  aplicarCamara(ctx, c);
  pintarCampo(ctx, dimensiones(doc.campo), s, bordeDe(doc.campo), marcasDe(doc.campo));
  for (const f of doc.flechas) pintarFlecha(ctx, f, factor, s);
  for (const e of enOrdenDeDibujo(doc.elementos)) {
    ctx.save();
    ctx.translate(e.x, e.y);
    const rot = e.rotacion + compensacion(c.rotacion, ELEMENTOS[e.tipo].derecho);
    ctx.rotate((rot * Math.PI) / 180);
    pintarElemento(ctx, e, factor, s);
    ctx.restore();
  }
  for (const t of doc.textos) {
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.rotate(((t.rotacion + compensacion(c.rotacion, true)) * Math.PI) / 180);
    pintarTexto(ctx, t, factor, s);
    ctx.restore();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** Imagen PNG de la pizarra con la vista y orientación actuales (lado largo en píxeles). */
export async function exportarImagen(
  doc: Pizarra,
  orientacion: OrientacionEfectiva,
  ladoLargo = 2400,
): Promise<Blob> {
  const rect = rectVisible(doc.campo, doc.vista);
  const wm = rect.x1 - rect.x0;
  const hm = rect.y1 - rect.y0;
  const proporcion = orientacion === "horizontal" ? hm / wm : wm / hm;
  const [ancho, alto] =
    proporcion <= 1
      ? [ladoLargo, Math.round(ladoLargo * proporcion)]
      : [Math.round(ladoLargo / proporcion), ladoLargo];
  const lienzo: Lienzo = crearLienzo(ancho, alto);
  const ctx = contexto2D(lienzo);
  ctx.fillStyle = COLORES.exterior;
  ctx.fillRect(0, 0, ancho, alto);
  pintarPizarra(ctx, doc, camaraEditor(rect, orientacion, ancho, alto));
  if ("convertToBlob" in lienzo) return lienzo.convertToBlob({ type: "image/png" });
  return new Promise((resolve, reject) =>
    lienzo.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("No se pudo crear la imagen"))),
      "image/png",
    ),
  );
}
