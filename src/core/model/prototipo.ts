import type { Vec2 } from "../geometry/vec";

/**
 * Modelo mínimo de la Fase 0. Se sustituirá por el documento de jugada versionado
 * (schemaVersion, fases, dibujos anclados) a partir de la Fase 4/7.
 */
export type Equipo = "local" | "visitante";

export interface FichaJugador {
  readonly id: string;
  readonly tipo: "jugador";
  readonly equipo: Equipo;
  readonly dorsal: number;
  readonly portero: boolean;
}

export interface FichaBalon {
  readonly id: string;
  readonly tipo: "balon";
}

export type Ficha = FichaJugador | FichaBalon;

/** Posición de cada ficha por id, en metros. */
export type Posiciones = Readonly<Record<string, Vec2>>;

/** Animación de prueba: dos posiciones y una duración en segundos. */
export interface AnimacionAB {
  readonly a: Posiciones;
  readonly b: Posiciones;
  readonly duracion: number;
}

export const DURACION_PROTOTIPO_S = 3;
export const ID_BALON = "balon";
