import { MEDIDAS, MEDIDAS_F7, type DimensionesCampo, type MedidasCampo } from "../geometry/campo";
import type { Vec2 } from "../geometry/vec";
import type { CapasActivas } from "../tacticas/capas";
import { nuevoId } from "../util/id";

/**
 * Documento de la pizarra (formato abierto y versionado). Todo en metros, con el origen en una
 * esquina del campo: x a lo largo (de portería a portería), y a lo ancho. Nunca píxeles.
 */
export const SCHEMA_VERSION = 2;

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
  /** Solo jugadores: mostrar el perfil (hacia dónde mira, según `rotacion`). */
  readonly perfil?: boolean;
}

/** Posición (y giro) de un elemento en un paso concreto de la animación. */
export interface PosicionPaso {
  readonly x: number;
  readonly y: number;
  readonly rotacion?: number;
  /**
   * Carrera curva hasta esta posición: cuánto se aparta su punto medio de la línea recta (m).
   * Va pegada a la carrera: si cambian el inicio o el final, la curva los sigue.
   */
  readonly curva?: Vec2;
  /** Segundos que espera antes de empezar a moverse en este paso (por defecto, 0). */
  readonly retardo?: number;
  /** Segundos que tarda en moverse (por defecto, la duración del paso). */
  readonly duracion?: number;
}

/**
 * Un paso (fotograma clave) de la animación. El primero es la colocación base de los elementos;
 * cada paso siguiente guarda solo lo que cambia respecto al anterior.
 */
export interface Paso {
  readonly id: string;
  /** Segundos de la transición desde el paso anterior hasta este. */
  readonly duracion: number;
  readonly posiciones: Readonly<Record<string, PosicionPaso>>;
}

export type TipoEjercicio = "entrenamiento" | "tactica";

export const TIPOS_EJERCICIO: Record<TipoEjercicio, { nombre: string; plural: string }> = {
  entrenamiento: { nombre: "Entrenamiento", plural: "Entrenamientos" },
  tactica: { nombre: "Táctica", plural: "Tácticas" },
};

export const DURACION_PASO_S = 1.5;

export type TipoFlecha = "pase" | "desmarque" | "conduccion" | "linea" | "lineaDiscontinua";

/** Dónde lleva punta una flecha o línea. */
export type Puntas = "final" | "ambas" | "ninguna";

/** Puntas por defecto: las flechas al final, las líneas sin punta. */
export function puntasPorDefecto(tipo: TipoFlecha): Puntas {
  return tipo === "linea" || tipo === "lineaDiscontinua" ? "ninguna" : "final";
}

export interface Flecha {
  readonly id: string;
  readonly tipo: TipoFlecha;
  readonly desde: Vec2;
  readonly hasta: Vec2;
  /** Punto de control de una curva cuadrática; sin él la flecha es recta. */
  readonly control?: Vec2;
  readonly color: string;
  /** Puntas elegidas a mano; sin esto, las del tipo. */
  readonly puntas?: Puntas;
  /** Paso (id) en el que se ve; sin él se ve en todos. */
  readonly paso?: string;
  /**
   * Elemento (jugador o balón) al que está pegado el inicio / el final: la flecha lo sigue al
   * moverlo y en la animación (`core/geometry/anclaje`). `desde`/`hasta` guardan entonces su
   * centro cuando se pegó.
   */
  readonly desdeId?: string;
  readonly hastaId?: string;
}

export interface Texto {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly texto: string;
  readonly rotacion: number;
  readonly escala: number;
  readonly color: string;
  /** Paso (id) en el que se ve; sin él se ve en todos. */
  readonly paso?: string;
}

export type FormaZona = "rect" | "elipse";

/** Zona marcada en el campo (rectángulo o círculo/elipse), centrada en (x, y). Medidas reales. */
export interface Zona {
  readonly id: string;
  readonly forma: FormaZona;
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
  readonly rotacion: number;
  readonly color: string;
  /** Borde discontinuo (si no, continuo). */
  readonly discontinua: boolean;
  /** Relleno suave del color. */
  readonly relleno: boolean;
  /** Paso (id) en el que se ve; sin él se ve en todos. */
  readonly paso?: string;
}

/** Trazo a mano alzada (lápiz). Puntos en metros. */
export interface DibujoLibre {
  readonly id: string;
  readonly puntos: readonly Vec2[];
  readonly color: string;
  /** Multiplicador del grosor base. */
  readonly grosor: number;
  /** Paso (id) en el que se ve; sin él se ve en todos. */
  readonly paso?: string;
}

export interface Pizarra {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly id: string;
  readonly nombre: string;
  readonly tipo: TipoEjercicio;
  readonly descripcion: string;
  readonly campo: Campo;
  readonly vista: Vista;
  readonly orientacion: Orientacion;
  readonly elementos: readonly Elemento[];
  readonly flechas: readonly Flecha[];
  readonly textos: readonly Texto[];
  readonly zonas: readonly Zona[];
  readonly dibujos: readonly DibujoLibre[];
  /** Siempre al menos uno. */
  readonly pasos: readonly Paso[];
  /** Capas tácticas encendidas (bloque, último defensor, carriles, espacios). */
  readonly capas?: CapasActivas;
}

export const CAMPOS: Record<TipoCampo, { nombre: string; largo: number; ancho: number }> = {
  f11: { nombre: "Fútbol 11", largo: 105, ancho: 68 },
  f7: { nombre: "Fútbol 7", largo: 60, ancho: 40 },
  libre: { nombre: "Espacio libre", largo: 40, ancho: 30 },
};

/** Campos con medidas a gusto (el espacio libre). */
export function esAMedida(tipo: TipoCampo): boolean {
  return tipo === "libre";
}

export const LIMITES_ESPACIO_LIBRE = { min: 5, max: 120 } as const;

export function crearCampo(tipo: TipoCampo, medidas?: { largo: number; ancho: number }): Campo {
  if (esAMedida(tipo) && medidas) {
    const lim = (v: number) =>
      Math.min(LIMITES_ESPACIO_LIBRE.max, Math.max(LIMITES_ESPACIO_LIBRE.min, v));
    return { tipo, largo: lim(medidas.largo), ancho: lim(medidas.ancho) };
  }
  const { largo, ancho } = CAMPOS[tipo];
  return { tipo, largo, ancho };
}

/** Medidas de las marcas y si hay que dibujarlas. */
export function marcasDe(campo: Campo): {
  medidas: MedidasCampo;
  marcas: boolean;
  contorno: boolean;
} {
  if (campo.tipo === "f7") return { medidas: MEDIDAS_F7, marcas: true, contorno: true };
  // Espacio libre: césped sin ninguna línea ni portería, para marcarlo todo a mano.
  if (campo.tipo === "libre") return { medidas: MEDIDAS, marcas: false, contorno: false };
  return { medidas: MEDIDAS, marcas: true, contorno: true };
}

/** «Fútbol 7» o «Espacio libre · 30 × 20 m». */
export function nombreCampo(campo: Campo): string {
  if (campo.tipo === "libre") return `Espacio libre · ${campo.largo} × ${campo.ancho} m`;
  return CAMPOS[campo.tipo].nombre;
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

export function crearPaso(duracion = DURACION_PASO_S): Paso {
  return { id: nuevoId(), duracion, posiciones: {} };
}

export function crearPizarraVacia(
  tipoCampo: TipoCampo = "f7",
  datos: {
    nombre?: string;
    tipo?: TipoEjercicio;
    descripcion?: string;
    medidas?: { largo: number; ancho: number };
  } = {},
): Pizarra {
  return {
    schemaVersion: SCHEMA_VERSION,
    id: nuevoId(),
    nombre: datos.nombre?.trim() || "Sin título",
    tipo: datos.tipo ?? "entrenamiento",
    descripcion: datos.descripcion ?? "",
    campo: crearCampo(tipoCampo, datos.medidas),
    vista: "completo",
    orientacion: "auto",
    elementos: [],
    flechas: [],
    textos: [],
    zonas: [],
    dibujos: [],
    pasos: [crearPaso()],
  };
}
