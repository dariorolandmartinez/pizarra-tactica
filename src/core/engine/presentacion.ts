import type { Pizarra } from "../model/pizarra";
import { inicioDePaso, lineaDeTiempo } from "./animacion";

/**
 * Modo presentación: paso a paso sobre la misma línea de tiempo que la reproducción y el vídeo.
 * Al avanzar se anima la transición hasta el paso siguiente y se queda quieto ahí; al volver se
 * salta al paso anterior sin animar. La velocidad (normal, lenta, muy lenta) estira el tiempo.
 */
export const VELOCIDADES = [1, 0.5, 0.25] as const;
export type Velocidad = (typeof VELOCIDADES)[number];
export const NOMBRE_VELOCIDAD: Record<Velocidad, string> = {
  1: "Normal",
  0.5: "Lenta",
  0.25: "Muy lenta",
};

export function siguienteVelocidad(v: Velocidad): Velocidad {
  const i = VELOCIDADES.indexOf(v);
  return VELOCIDADES[(i + 1) % VELOCIDADES.length]!;
}

/** Un movimiento en marcha: del instante `desde` al `hasta` de la línea de tiempo. */
export interface Movimiento {
  readonly desde: number;
  readonly hasta: number;
  /** Momento (ms, reloj de la pantalla) en que estaba en `desde`. */
  readonly inicioMs: number;
  readonly velocidad: number;
}

export interface EstadoPresentacion {
  /** Paso donde está quieto, o al que acabará llegando el movimiento. */
  readonly paso: number;
  readonly movimiento: Movimiento | null;
}

type Doc = Pick<Pizarra, "pasos">;

export const EMPEZAR: EstadoPresentacion = { paso: 0, movimiento: null };

/** Inicio de la transición hacia el paso k (k ≥ 1). */
function inicioTransicion(p: Doc, k: number): number {
  return lineaDeTiempo(p).find((x) => x.tipo === "transicion" && x.paso === k)?.inicio ?? 0;
}

/** Instante de la línea de tiempo que se ve ahora. */
export function instante(p: Doc, e: EstadoPresentacion, ahoraMs: number): number {
  const m = e.movimiento;
  if (!m) return inicioDePaso(p, e.paso);
  return Math.min(m.hasta, m.desde + (Math.max(0, ahoraMs - m.inicioMs) / 1000) * m.velocidad);
}

/** Paso que se ve en el instante t (en una transición, el paso al que se va). */
export function pasoEnInstante(p: Doc, t: number): number {
  const tramos = lineaDeTiempo(p);
  return (tramos.find((x) => t < x.fin) ?? tramos.at(-1))?.paso ?? 0;
}

/** Paso que se ve ahora (para el «Paso 2 de 4»). */
export function pasoVisible(p: Doc, e: EstadoPresentacion, ahoraMs: number): number {
  return e.movimiento ? pasoEnInstante(p, instante(p, e, ahoraMs)) : e.paso;
}

/** Cuando el movimiento llega a su final, se queda quieto en su paso. */
export function actualizar(p: Doc, e: EstadoPresentacion, ahoraMs: number): EstadoPresentacion {
  if (e.movimiento && instante(p, e, ahoraMs) >= e.movimiento.hasta - 1e-9) {
    return { paso: e.paso, movimiento: null };
  }
  return e;
}

const moverHasta = (
  p: Doc,
  k: number,
  desde: number,
  ahoraMs: number,
  velocidad: number,
): EstadoPresentacion => ({
  paso: k,
  movimiento: { desde, hasta: inicioDePaso(p, k), inicioMs: ahoraMs, velocidad },
});

/** Avanzar: si algo se mueve, termina ya ese movimiento; si no, anima hasta el paso siguiente. */
export function siguiente(
  p: Doc,
  e: EstadoPresentacion,
  ahoraMs: number,
  velocidad: number,
): EstadoPresentacion {
  if (e.movimiento) return { paso: pasoVisible(p, e, ahoraMs), movimiento: null };
  if (e.paso >= p.pasos.length - 1) return e;
  const k = e.paso + 1;
  return moverHasta(p, k, inicioTransicion(p, k), ahoraMs, velocidad);
}

/** Volver: salta al paso anterior al que se ve (sin animar hacia atrás). */
export function anterior(p: Doc, e: EstadoPresentacion, ahoraMs: number): EstadoPresentacion {
  return { paso: Math.max(0, pasoVisible(p, e, ahoraMs) - 1), movimiento: null };
}

/** Repetir el movimiento que llega al paso que se ve. */
export function repetir(
  p: Doc,
  e: EstadoPresentacion,
  ahoraMs: number,
  velocidad: number,
): EstadoPresentacion {
  const k = pasoVisible(p, e, ahoraMs);
  if (k <= 0) return { paso: 0, movimiento: null };
  return moverHasta(p, k, inicioTransicion(p, k), ahoraMs, velocidad);
}

/** Todo seguido hasta el último paso (desde el principio si ya está en el último). */
export function todoSeguido(
  p: Doc,
  e: EstadoPresentacion,
  ahoraMs: number,
  velocidad: number,
): EstadoPresentacion {
  const ultimo = p.pasos.length - 1;
  if (ultimo <= 0) return e;
  const k = e.movimiento ? pasoVisible(p, e, ahoraMs) : e.paso;
  const desde = e.movimiento
    ? instante(p, e, ahoraMs)
    : k >= ultimo
      ? inicioTransicion(p, 1)
      : inicioTransicion(p, k + 1);
  return moverHasta(p, ultimo, desde, ahoraMs, velocidad);
}

/** Cambiar la velocidad sin saltos: el movimiento sigue desde donde está. */
export function conVelocidad(
  p: Doc,
  e: EstadoPresentacion,
  ahoraMs: number,
  velocidad: number,
): EstadoPresentacion {
  if (!e.movimiento) return e;
  return {
    paso: e.paso,
    movimiento: { ...e.movimiento, desde: instante(p, e, ahoraMs), inicioMs: ahoraMs, velocidad },
  };
}
