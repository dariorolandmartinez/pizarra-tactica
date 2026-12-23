import type { Vec2 } from "./vec";

/**
 * Carrera de un jugador (o del balón) entre dos pasos: recta, o curva de Bézier cuadrática
 * guardada como «curva» = cuánto se aparta su punto medio del punto medio de la recta.
 */
const medioRecta = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Punto de control de la Bézier: su punto medio (t = 0,5) queda en medio + curva. */
export function controlDeCarrera(a: Vec2, b: Vec2, curva: Vec2): Vec2 {
  const m = medioRecta(a, b);
  return { x: m.x + 2 * curva.x, y: m.y + 2 * curva.y };
}

/** Punto de la carrera en `s` (0 = salida, 1 = llegada). */
export function puntoDeCarrera(a: Vec2, b: Vec2, curva: Vec2 | undefined, s: number): Vec2 {
  if (!curva) return { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s };
  const c = controlDeCarrera(a, b, curva);
  const r = 1 - s;
  return {
    x: r * r * a.x + 2 * r * s * c.x + s * s * b.x,
    y: r * r * a.y + 2 * r * s * c.y + s * s * b.y,
  };
}

/** Punto medio de la carrera (donde va el asa para curvarla). */
export function medioDeCarrera(a: Vec2, b: Vec2, curva: Vec2 | undefined): Vec2 {
  const m = medioRecta(a, b);
  return curva ? { x: m.x + curva.x, y: m.y + curva.y } : m;
}

/** Curva que deja el punto medio de la carrera en `p` (al arrastrar el asa). */
export function curvaDesdeMedio(a: Vec2, b: Vec2, p: Vec2): Vec2 {
  const m = medioRecta(a, b);
  return { x: p.x - m.x, y: p.y - m.y };
}

/** Curva por defecto al pulsar «Curvar»: hacia un lado, un cuarto de la distancia. */
export function curvaPorDefecto(a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { x: -dy * 0.25, y: dx * 0.25 };
}

/** Puntos para dibujar la carrera. */
export function muestrearCarrera(a: Vec2, b: Vec2, curva: Vec2 | undefined, n = 24): Vec2[] {
  if (!curva) return [a, b];
  return Array.from({ length: n + 1 }, (_, i) => puntoDeCarrera(a, b, curva, i / n));
}
