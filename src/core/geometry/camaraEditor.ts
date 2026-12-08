import { marcasDe, type Campo, type Orientacion, type Vista } from "../model/pizarra";
import type { Margenes } from "./campo";
import type { Vec2 } from "./vec";

/** Rectángulo en metros del campo. */
export interface RectMetros {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export type OrientacionEfectiva = "horizontal" | "vertical";

/**
 * Transformación de metros a píxeles de pantalla, en el mismo orden que Konva aplica a un grupo:
 * pantalla = (x, y) + R(rotacion) · (escala · metros). Con rotación -90° la portería de x = largo
 * queda arriba.
 */
export interface CamaraEditor {
  readonly escala: number;
  readonly x: number;
  readonly y: number;
  readonly rotacion: 0 | -90;
}

/** Borde de césped alrededor de las líneas (cabe la portería). */
export function bordeDe(campo: Campo): number {
  return Math.min(4, Math.max(1.5, 0.04 * Math.max(campo.largo, campo.ancho)));
}

/**
 * Parte del campo que se ve. «Medio» muestra la mitad que ataca hacia x = largo, con el círculo
 * central entero.
 */
export function rectVisible(campo: Campo, vista: Vista): RectMetros {
  const b = bordeDe(campo);
  const { medidas, marcas } = marcasDe(campo);
  const margenMedio = marcas ? Math.max(b, medidas.radioCirculoCentral + 1) : b;
  const x0 = vista === "medio" ? campo.largo / 2 - margenMedio : -b;
  return { x0, y0: -b, x1: campo.largo + b, y1: campo.ancho + b };
}

/**
 * Orientación real en pantalla. En «auto» se elige la que mejor llena el espacio disponible:
 * el campo completo sale horizontal en pantallas apaisadas y vertical en el móvil; el medio
 * campo, al revés (con la portería arriba en pantallas apaisadas).
 */
export function orientacionEfectiva(
  o: Orientacion,
  anchoPx: number,
  altoPx: number,
  rect: RectMetros,
): OrientacionEfectiva {
  if (o !== "auto") return o;
  if (anchoPx <= 0 || altoPx <= 0) return "horizontal";
  const pantalla = Math.log(anchoPx / altoPx);
  const horizontal = Math.log((rect.x1 - rect.x0) / (rect.y1 - rect.y0));
  return Math.abs(horizontal - pantalla) <= Math.abs(-horizontal - pantalla)
    ? "horizontal"
    : "vertical";
}

const SIN_MARGENES: Margenes = { arriba: 0, abajo: 0, izquierda: 0, derecha: 0 };

export function camaraEditor(
  rect: RectMetros,
  orientacion: OrientacionEfectiva,
  anchoPx: number,
  altoPx: number,
  reservado: Margenes = SIN_MARGENES,
): CamaraEditor {
  const uw = Math.max(1, anchoPx - reservado.izquierda - reservado.derecha);
  const uh = Math.max(1, altoPx - reservado.arriba - reservado.abajo);
  const wm = rect.x1 - rect.x0;
  const hm = rect.y1 - rect.y0;
  if (orientacion === "horizontal") {
    const s = Math.min(uw / wm, uh / hm);
    return {
      escala: s,
      x: reservado.izquierda + (uw - wm * s) / 2 - rect.x0 * s,
      y: reservado.arriba + (uh - hm * s) / 2 - rect.y0 * s,
      rotacion: 0,
    };
  }
  const s = Math.min(uw / hm, uh / wm);
  return {
    escala: s,
    x: reservado.izquierda + (uw - hm * s) / 2 - rect.y0 * s,
    y: reservado.arriba + (uh - wm * s) / 2 + rect.x1 * s,
    rotacion: -90,
  };
}

export function aPantalla(c: CamaraEditor, p: Vec2): Vec2 {
  return c.rotacion === 0
    ? { x: c.x + c.escala * p.x, y: c.y + c.escala * p.y }
    : { x: c.x + c.escala * p.y, y: c.y - c.escala * p.x };
}

export function aMetros(c: CamaraEditor, p: Vec2): Vec2 {
  return c.rotacion === 0
    ? { x: (p.x - c.x) / c.escala, y: (p.y - c.y) / c.escala }
    : { x: (c.y - p.y) / c.escala, y: (p.x - c.x) / c.escala };
}

/** Zoom alrededor de un punto de pantalla: devuelve la nueva posición del escenario. */
export function zoomEnPunto(
  escalaActual: number,
  posicionActual: Vec2,
  punto: Vec2,
  escalaNueva: number,
): Vec2 {
  const local = {
    x: (punto.x - posicionActual.x) / escalaActual,
    y: (punto.y - posicionActual.y) / escalaActual,
  };
  return { x: punto.x - local.x * escalaNueva, y: punto.y - local.y * escalaNueva };
}
