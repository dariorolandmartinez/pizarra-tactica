import type { Pizarra } from "../model/pizarra";
import {
  anterior,
  actualizar,
  conVelocidad,
  EMPEZAR,
  repetir,
  siguiente,
  todoSeguido,
  type EstadoPresentacion,
} from "./presentacion";

/**
 * Presentación de varias pantallas seguidas (una sesión: portada, ficha de cada ejercicio y su
 * campo). Cada pantalla es un campo animado (su ejercicio) o una de texto (null). Avanzar
 * recorre los pasos del campo y, al acabar, pasa a la pantalla siguiente; volver hace el camino
 * al revés (de una ficha se vuelve al último paso del ejercicio anterior). Un ejercicio suelto
 * es una sola pantalla de campo y se comporta igual que antes.
 */
type Doc = Pick<Pizarra, "pasos">;
export type Pantallas = readonly (Doc | null)[];

export interface EstadoDiapositivas {
  /** Pantalla que se ve. */
  readonly i: number;
  /** Estado del campo de esa pantalla (si lo tiene). */
  readonly campo: EstadoPresentacion;
}

export const PRIMERA: EstadoDiapositivas = { i: 0, campo: EMPEZAR };

const ultimoPaso = (d: Doc): EstadoPresentacion => ({
  paso: d.pasos.length - 1,
  movimiento: null,
});

export function avanzar(
  pantallas: Pantallas,
  e: EstadoDiapositivas,
  ahoraMs: number,
  velocidad: number,
): EstadoDiapositivas {
  const d = pantallas[e.i];
  if (d && (e.campo.movimiento || e.campo.paso < d.pasos.length - 1)) {
    return { i: e.i, campo: siguiente(d, e.campo, ahoraMs, velocidad) };
  }
  if (e.i >= pantallas.length - 1) return e;
  return { i: e.i + 1, campo: EMPEZAR };
}

export function retroceder(
  pantallas: Pantallas,
  e: EstadoDiapositivas,
  ahoraMs: number,
): EstadoDiapositivas {
  const d = pantallas[e.i];
  if (d && (e.campo.movimiento || e.campo.paso > 0)) {
    return { i: e.i, campo: anterior(d, e.campo, ahoraMs) };
  }
  if (e.i <= 0) return PRIMERA;
  const previa = pantallas[e.i - 1];
  return { i: e.i - 1, campo: previa ? ultimoPaso(previa) : EMPEZAR };
}

/** Saltar a una pantalla (desde su principio). */
export function irA(pantallas: Pantallas, i: number): EstadoDiapositivas {
  return { i: Math.min(Math.max(0, i), Math.max(0, pantallas.length - 1)), campo: EMPEZAR };
}

/** Lo que solo afecta al campo de la pantalla actual (repetir, todo seguido, velocidad). */
function enCampo(
  pantallas: Pantallas,
  e: EstadoDiapositivas,
  f: (d: Doc, c: EstadoPresentacion) => EstadoPresentacion,
): EstadoDiapositivas {
  const d = pantallas[e.i];
  if (!d) return e;
  const campo = f(d, e.campo);
  return campo === e.campo ? e : { i: e.i, campo };
}

export const actualizarPantalla = (p: Pantallas, e: EstadoDiapositivas, ahoraMs: number) =>
  enCampo(p, e, (d, c) => actualizar(d, c, ahoraMs));
export const repetirEnPantalla = (
  p: Pantallas,
  e: EstadoDiapositivas,
  ahoraMs: number,
  v: number,
) => enCampo(p, e, (d, c) => repetir(d, c, ahoraMs, v));
export const todoSeguidoEnPantalla = (
  p: Pantallas,
  e: EstadoDiapositivas,
  ahoraMs: number,
  v: number,
) => enCampo(p, e, (d, c) => todoSeguido(d, c, ahoraMs, v));
export const velocidadEnPantalla = (
  p: Pantallas,
  e: EstadoDiapositivas,
  ahoraMs: number,
  v: number,
) => enCampo(p, e, (d, c) => conVelocidad(d, c, ahoraMs, v));
