import { MEDIDAS, MEDIDAS_F7, type DimensionesCampo, type MedidasCampo } from "../geometry/campo";
import type { Vec2 } from "../geometry/vec";
import { nuevoId } from "../util/id";

/**
 * Documento de la pizarra (formato abierto y versionado). Todo en metros, con el origen en una
 * esquina del campo: x a lo largo (de portería a portería), y a lo ancho. Nunca píxeles.
 */
export const SCHEMA_VERSION = 1;

export type TipoCampo = "f11" | "f7" | "libre";
/** Qué parte del campo se ve. Cambiar de vista no mueve nada. */
export type Vista = "completo" | "medio";
/** "auto" = horizontal en pantallas apaisadas y vertical en pantallas altas (móvil). */
export type Orientacion = "auto" | "horizontal" | "vertical";

export interface Campo {
  readonly tipo: TipoCampo;
  readonly largo: number;
  readonly ancho: number;
}

export type TipoElemento =
  | "jugador"
  | "balon"
  | "cono"
  | "pica"
  | "escalera"
  | "porteria"
  | "miniPorteria"
  | "valla"
  | "aro"
  | "muneco";

export interface Elemento {
  readonly id: string;
  readonly tipo: TipoElemento;
  readonly x: number;
  readonly y: number;
  /** Grados, sentido horario. */
  readonly rotacion: number;
  /** Multiplicador sobre el tamaño base del tipo. */
  readonly escala: number;
  readonly color: string;
  /** Solo jugadores: dorsal o texto corto que se ve dentro de la ficha. */
  readonly dorsal?: string;
  /** Solo jugadores: nombre o demarcación que se ve debajo. */
  readonly nombre?: string;
}

export type TipoFlecha = "pase" | "desmarque" | "conduccion" | "linea";

export interface Flecha {
  readonly id: string;
  readonly tipo: TipoFlecha;
  readonly desde: Vec2;
  readonly hasta: Vec2;
  /** Punto de control de una curva cuadrática; sin él la flecha es recta. */
  readonly control?: Vec2;
  readonly color: string;
}

export interface Texto {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly texto: string;
  readonly rotacion: number;
  readonly escala: number;
  readonly color: string;
}

export interface Pizarra {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly id: string;
  readonly nombre: string;
  readonly campo: Campo;
  readonly vista: Vista;
  readonly orientacion: Orientacion;
  readonly elementos: readonly Elemento[];
  readonly flechas: readonly Flecha[];
  readonly textos: readonly Texto[];
}

export const CAMPOS: Record<TipoCampo, { nombre: string; largo: number; ancho: number }> = {
  f11: { nombre: "Fútbol 11", largo: 105, ancho: 68 },
  f7: { nombre: "Fútbol 7", largo: 60, ancho: 40 },
  libre: { nombre: "Espacio libre", largo: 40, ancho: 30 },
};

export const LIMITES_ESPACIO_LIBRE = { min: 5, max: 120 } as const;

export function crearCampo(tipo: TipoCampo, medidas?: { largo: number; ancho: number }): Campo {
  if (tipo === "libre" && medidas) {
    const lim = (v: number) =>
      Math.min(LIMITES_ESPACIO_LIBRE.max, Math.max(LIMITES_ESPACIO_LIBRE.min, v));
    return { tipo, largo: lim(medidas.largo), ancho: lim(medidas.ancho) };
  }
  const { largo, ancho } = CAMPOS[tipo];
  return { tipo, largo, ancho };
}

/** Medidas de las marcas y si hay que dibujarlas. */
export function marcasDe(campo: Campo): { medidas: MedidasCampo; marcas: boolean } {
  if (campo.tipo === "f7") return { medidas: MEDIDAS_F7, marcas: true };
  if (campo.tipo === "libre") return { medidas: MEDIDAS, marcas: false };
  return { medidas: MEDIDAS, marcas: true };
}

export function dimensiones(campo: Campo): DimensionesCampo {
  return { largo: campo.largo, ancho: campo.ancho };
}

/**
 * Factor de tamaño de fichas y material respecto a fútbol 11. Crece con la raíz del tamaño del
 * campo: en F7 o en un espacio reducido las fichas son algo más grandes en proporción, que es lo
 * que se quiere con menos jugadores.
 */
export function factorTamano(campo: Campo): number {
  const f = Math.sqrt(Math.max(campo.largo, campo.ancho) / 105);
  return Math.min(1.2, Math.max(0.35, f));
}

export function crearPizarraVacia(tipo: TipoCampo = "f11", nombre = "Pizarra"): Pizarra {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: nuevoId(),
    nombre,
    campo: crearCampo(tipo),
    vista: "completo",
    orientacion: "auto",
    elementos: [],
    flechas: [],
    textos: [],
  };
}
