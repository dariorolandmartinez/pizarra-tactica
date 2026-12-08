import { nuevoId } from "../util/id";
import type { Vec2 } from "./vec";

/**
 * Dibujos sobre un vídeo o una imagen (explicación en directo). Coordenadas normalizadas 0–1
 * respecto al rectángulo donde se ve el vídeo, para que no se descoloquen al girar la pantalla.
 */
export type HerramientaAnotacion = "lapiz" | "flecha" | "flechaDiscontinua" | "circulo" | "rect";

export type Anotacion =
  | {
      readonly id: string;
      readonly tipo: "lapiz";
      readonly puntos: readonly Vec2[];
      readonly color: string;
    }
  | {
      readonly id: string;
      readonly tipo: "flecha" | "flechaDiscontinua" | "circulo" | "rect";
      readonly desde: Vec2;
      readonly hasta: Vec2;
      readonly color: string;
    };

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
}

/** Rectángulo que ocupa un contenido de tamaño propio encajado («contain») en un contenedor. */
export function encajar(
  anchoContenedor: number,
  altoContenedor: number,
  anchoPropio: number,
  altoPropio: number,
): Rect {
  if (anchoPropio <= 0 || altoPropio <= 0)
    return { x: 0, y: 0, ancho: anchoContenedor, alto: altoContenedor };
  const s = Math.min(anchoContenedor / anchoPropio, altoContenedor / altoPropio);
  const ancho = anchoPropio * s;
  const alto = altoPropio * s;
  return { x: (anchoContenedor - ancho) / 2, y: (altoContenedor - alto) / 2, ancho, alto };
}

export function aNormalizado(r: Rect, p: Vec2): Vec2 {
  return { x: (p.x - r.x) / r.ancho, y: (p.y - r.y) / r.alto };
}

export function aPixeles(r: Rect, p: Vec2): Vec2 {
  return { x: r.x + p.x * r.ancho, y: r.y + p.y * r.alto };
}

/** Tamaño de trazo según el tamaño en pantalla (equivale al «factor» de los pintores). */
export function factorAnotacion(r: Rect): number {
  return Math.min(16, Math.max(5, Math.hypot(r.ancho, r.alto) / 100));
}

export function crearAnotacion(tipo: HerramientaAnotacion, desde: Vec2, color: string): Anotacion {
  return tipo === "lapiz"
    ? { id: nuevoId(), tipo, puntos: [desde], color }
    : { id: nuevoId(), tipo, desde, hasta: desde, color };
}

/** ¿Merece la pena guardar lo dibujado? (descarta toques sin movimiento). */
export function esValida(a: Anotacion, r: Rect): boolean {
  if (a.tipo === "lapiz") return a.puntos.length >= 2;
  const p = aPixeles(r, a.desde);
  const q = aPixeles(r, a.hasta);
  return Math.hypot(q.x - p.x, q.y - p.y) >= 10;
}

function distanciaASegmento(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** ¿El punto `p` (píxeles) toca la anotación? Sirve para la goma. */
export function tocaAnotacion(a: Anotacion, r: Rect, p: Vec2, tolerancia: number): boolean {
  if (a.tipo === "lapiz") {
    const pts = a.puntos.map((q) => aPixeles(r, q));
    for (let i = 1; i < pts.length; i++) {
      if (distanciaASegmento(p, pts[i - 1]!, pts[i]!) <= tolerancia) return true;
    }
    return pts.length === 1 && Math.hypot(p.x - pts[0]!.x, p.y - pts[0]!.y) <= tolerancia;
  }
  const d = aPixeles(r, a.desde);
  const h = aPixeles(r, a.hasta);
  if (a.tipo === "flecha" || a.tipo === "flechaDiscontinua") {
    return distanciaASegmento(p, d, h) <= tolerancia;
  }
  const cx = (d.x + h.x) / 2;
  const cy = (d.y + h.y) / 2;
  const rx = Math.abs(h.x - d.x) / 2;
  const ry = Math.abs(h.y - d.y) / 2;
  if (a.tipo === "rect") {
    return Math.abs(p.x - cx) <= rx + tolerancia && Math.abs(p.y - cy) <= ry + tolerancia;
  }
  const ex = (p.x - cx) / (rx + tolerancia);
  const ey = (p.y - cy) / (ry + tolerancia);
  return ex * ex + ey * ey <= 1;
}

/** Formato mm:ss del tiempo de un vídeo. */
export function formatoTiempo(segundos: number): string {
  if (!Number.isFinite(segundos) || segundos < 0) return "0:00";
  const m = Math.floor(segundos / 60);
  const s = Math.floor(segundos % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
