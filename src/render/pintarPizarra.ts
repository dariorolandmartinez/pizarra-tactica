import {
  bordeDe,
  camaraEditor,
  rectVisible,
  type CamaraEditor,
  type OrientacionEfectiva,
} from "@/core/geometry/camaraEditor";
import {
  TIEMPOS,
  estadoAnimado,
  estadoDePaso,
  posicionesPorPaso,
  type EstadoAnimado,
} from "@/core/engine/animacion";
import { ELEMENTOS, enOrdenDeDibujo } from "@/core/model/elementos";
import {
  dimensiones,
  factorTamano,
  marcasDe,
  type Elemento,
  type Pizarra,
} from "@/core/model/pizarra";
import { calcularCapas, hayCapas } from "@/core/tacticas/capas";
import { pintarCapas, pintarEtiquetasCapas } from "./capas";
import { contexto2D, crearLienzo, type Lienzo } from "./lienzo";
import type { PintorDeFotograma } from "./pintorEscena";
import { COLORES, pintarCampo, type Ctx2D } from "./pintores";
import {
  pintarDibujo,
  pintarElemento,
  pintarFlecha,
  pintarTexto,
  pintarZona,
} from "./pintoresPizarra";

/** Grados a sumar para que un elemento «derecho» no gire con el campo en vertical. */
export function compensacion(rotacionCamara: number, derecho: boolean): number {
  return derecho ? -rotacionCamara : 0;
}

function aplicarCamara(ctx: Ctx2D, c: CamaraEditor): void {
  ctx.setTransform(1, 0, 0, 1, c.x, c.y);
  ctx.rotate((c.rotacion * Math.PI) / 180);
  ctx.scale(c.escala, c.escala);
}

/** Rotación del nodo de un elemento y ángulo de su perfil, según la cámara. */
export function giroDeElemento(
  e: Elemento,
  rotacion: number,
  rotacionCamara: number,
): { nodo: number; perfil: number | null } {
  const comp = compensacion(rotacionCamara, ELEMENTOS[e.tipo].derecho);
  if (e.tipo === "jugador") {
    // La ficha (y su dorsal) siempre derecha; el perfil mira en la dirección del campo.
    return { nodo: comp, perfil: e.perfil ? rotacion - comp : null };
  }
  return { nodo: rotacion + comp, perfil: null };
}

/**
 * Pinta flechas, elementos y textos de un estado (paso o instante de la animación). El contexto
 * ya debe estar en metros (cámara aplicada).
 */
export function pintarContenido(
  ctx: Ctx2D,
  doc: Pizarra,
  estado: EstadoAnimado,
  pxPorMetro: number,
  rotacionCamara: number,
): void {
  const factor = factorTamano(doc.campo);
  const capas = hayCapas(doc.capas) ? calcularCapas(doc, estado.posiciones) : null;
  if (capas) pintarCapas(ctx, capas, pxPorMetro, doc.campo);
  for (const { z, alfa } of estado.zonas) {
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.translate(z.x, z.y);
    ctx.rotate((z.rotacion * Math.PI) / 180);
    pintarZona(ctx, z, factor, pxPorMetro);
    ctx.restore();
  }
  for (const { d, alfa } of estado.dibujos) {
    ctx.save();
    ctx.globalAlpha = alfa;
    pintarDibujo(ctx, d, factor, pxPorMetro);
    ctx.restore();
  }
  for (const { f, alfa } of estado.flechas) {
    ctx.save();
    ctx.globalAlpha = alfa;
    pintarFlecha(ctx, f, factor, pxPorMetro);
    ctx.restore();
  }
  for (const e of enOrdenDeDibujo(doc.elementos)) {
    const pos = estado.posiciones.get(e.id);
    if (!pos) continue;
    const giro = giroDeElemento(e, pos.rotacion, rotacionCamara);
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.rotate((giro.nodo * Math.PI) / 180);
    pintarElemento(ctx, e, factor, pxPorMetro, giro.perfil);
    ctx.restore();
  }
  for (const { t, alfa } of estado.textos) {
    ctx.save();
    ctx.globalAlpha = alfa;
    ctx.translate(t.x, t.y);
    ctx.rotate(((t.rotacion + compensacion(rotacionCamara, true)) * Math.PI) / 180);
    pintarTexto(ctx, t, factor, pxPorMetro);
    ctx.restore();
  }
  if (capas) {
    pintarEtiquetasCapas(
      ctx,
      capas,
      pxPorMetro,
      compensacion(rotacionCamara, true),
      doc.campo,
      factor,
    );
  }
}

/** Pinta la pizarra completa (campo y contenido) con una cámara dada. */
export function pintarPizarra(
  ctx: Ctx2D,
  doc: Pizarra,
  c: CamaraEditor,
  estado: EstadoAnimado = estadoDePaso(doc, 0),
): void {
  aplicarCamara(ctx, c);
  pintarCampo(ctx, dimensiones(doc.campo), c.escala, bordeDe(doc.campo), marcasDe(doc.campo));
  pintarContenido(ctx, doc, estado, c.escala, c.rotacion);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

/** Tamaño en píxeles de un lienzo con la forma de la vista, con el lado largo dado. */
export function tamanoParaVista(
  doc: Pizarra,
  orientacion: OrientacionEfectiva,
  ladoLargo: number,
): { ancho: number; alto: number; aspecto: number } {
  const rect = rectVisible(doc.campo, doc.vista);
  const wm = rect.x1 - rect.x0;
  const hm = rect.y1 - rect.y0;
  const aspecto = orientacion === "horizontal" ? wm / hm : hm / wm;
  return aspecto >= 1
    ? { ancho: ladoLargo, alto: Math.round(ladoLargo / aspecto), aspecto }
    : { ancho: Math.round(ladoLargo * aspecto), alto: ladoLargo, aspecto };
}

/** Pintor de fotogramas para el vídeo: el instante `t` de la animación en un lienzo de ancho × alto. */
export function crearPintorVideo(
  doc: Pizarra,
  orientacion: OrientacionEfectiva,
): PintorDeFotograma {
  const rect = rectVisible(doc.campo, doc.vista);
  const porPaso = posicionesPorPaso(doc);
  return (ctx, t, ancho, alto) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORES.exterior;
    ctx.fillRect(0, 0, ancho, alto);
    const c = camaraEditor(rect, orientacion, ancho, alto);
    pintarPizarra(ctx, doc, c, estadoAnimado(doc, t, TIEMPOS, porPaso));
  };
}

/** Imagen PNG de la pizarra en un paso, con la vista y orientación actuales. */
export async function exportarImagen(
  doc: Pizarra,
  orientacion: OrientacionEfectiva,
  paso = 0,
  ladoLargo = 2400,
): Promise<Blob> {
  const rect = rectVisible(doc.campo, doc.vista);
  const { ancho, alto } = tamanoParaVista(doc, orientacion, ladoLargo);
  const lienzo: Lienzo = crearLienzo(ancho, alto);
  const ctx = contexto2D(lienzo);
  ctx.fillStyle = COLORES.exterior;
  ctx.fillRect(0, 0, ancho, alto);
  pintarPizarra(ctx, doc, camaraEditor(rect, orientacion, ancho, alto), estadoDePaso(doc, paso));
  if ("convertToBlob" in lienzo) return lienzo.convertToBlob({ type: "image/png" });
  return new Promise((resolve, reject) =>
    lienzo.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("No se pudo crear la imagen"))),
      "image/png",
    ),
  );
}
