import type { Anotacion } from "../geometry/anotaciones";
import { nuevoId } from "../util/id";

/**
 * Clips de vídeo guardados en la app. Los dibujos pertenecen a un momento del vídeo («parada»):
 * se ven cuando el vídeo está en ese instante y, al reproducir, el vídeo se para solo ahí.
 */
export interface Parada {
  /** Segundos desde el principio del vídeo (o del clip, una vez guardado). */
  readonly t: number;
  readonly anotaciones: readonly Anotacion[];
}

export interface Clip {
  readonly id: string;
  readonly nombre: string;
  readonly carpetaId: string | null;
  readonly creado: number;
  readonly duracion: number;
  readonly ancho: number;
  readonly alto: number;
  /** De dónde salió: nombre del archivo y tramo (segundos) del vídeo original. */
  readonly origen: { readonly archivo: string; readonly inicio: number; readonly fin: number };
  /** Dibujos, con tiempos relativos al clip. */
  readonly paradas: readonly Parada[];
  /** Partido del que sale (para verlo en su «pack» de análisis). */
  readonly partidoId?: string;
}

export interface Carpeta {
  readonly id: string;
  readonly nombre: string;
  readonly creada: number;
}

/** Diferencia máxima (s) para considerar que el vídeo está «en» una parada (≈ un fotograma). */
export const TOLERANCIA_PARADA = 0.04;
/** Duración mínima de un clip. */
export const DURACION_MINIMA_CLIP = 0.5;

const redondear = (t: number) => Math.round(t * 1000) / 1000;

/** Dibujos que se ven en el instante t. */
export function anotacionesEn(paradas: readonly Parada[], t: number): readonly Anotacion[] {
  return paradas.find((p) => Math.abs(p.t - t) <= TOLERANCIA_PARADA)?.anotaciones ?? [];
}

/** Sustituye los dibujos del instante t (si quedan vacíos, la parada desaparece). Ordenadas. */
export function fijarAnotaciones(
  paradas: readonly Parada[],
  t: number,
  anotaciones: readonly Anotacion[],
): Parada[] {
  const existente = paradas.find((p) => Math.abs(p.t - t) <= TOLERANCIA_PARADA);
  const tt = existente ? existente.t : redondear(t);
  const resto = paradas.filter((p) => p !== existente);
  const nuevas = anotaciones.length ? [...resto, { t: tt, anotaciones }] : resto;
  return nuevas.sort((a, b) => a.t - b.t);
}

/**
 * Parada que se cruza al avanzar la reproducción de `desde` a `hasta` (para pararse en ella).
 * No cuenta la parada en la que ya se estaba al arrancar.
 */
export function paradaCruzada(
  paradas: readonly Parada[],
  desde: number,
  hasta: number,
): Parada | undefined {
  if (hasta <= desde) return undefined;
  return paradas.find((p) => p.t > desde + TOLERANCIA_PARADA && p.t <= hasta);
}

/** Inicio y fin válidos dentro del vídeo, o null si el tramo es demasiado corto. */
export function tramoValido(
  inicio: number | null,
  fin: number | null,
  duracion: number,
): { inicio: number; fin: number } | null {
  if (inicio === null || fin === null || !(duracion > 0)) return null;
  const a = Math.max(0, Math.min(inicio, fin));
  const b = Math.min(duracion, Math.max(inicio, fin));
  return b - a >= DURACION_MINIMA_CLIP ? { inicio: redondear(a), fin: redondear(b) } : null;
}

/** Paradas del tramo, con el tiempo contado desde el inicio del clip. */
export function paradasDelTramo(paradas: readonly Parada[], inicio: number, fin: number): Parada[] {
  return paradas
    .filter((p) => p.t >= inicio - TOLERANCIA_PARADA && p.t <= fin + TOLERANCIA_PARADA)
    .map((p) => ({ ...p, t: redondear(Math.max(0, p.t - inicio)) }));
}

function mmss(t: number): string {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** «Clip 12:34» a partir del minuto del vídeo original. */
export function nombrePorDefecto(inicio: number): string {
  return `Clip ${mmss(inicio)}`;
}

/** «0:15», «1:02». */
export function textoDuracion(segundos: number): string {
  return mmss(Math.round(segundos));
}

/** Clip nuevo con su id y fecha. */
export function crearClip(datos: Omit<Clip, "id" | "creado">, ahora: number = Date.now()): Clip {
  return { ...datos, id: nuevoId(), creado: ahora };
}

/**
 * Parada que cae en el fotograma [inicio, fin) y aún no se ha usado (al exportar un clip con
 * dibujos, ahí se congela la imagen). Tiene en cuenta la tolerancia de una parada.
 */
export function paradaDeFotograma(
  paradas: readonly Parada[],
  inicio: number,
  fin: number,
  usadas: ReadonlySet<Parada>,
): Parada | undefined {
  return paradas.find(
    (p) => !usadas.has(p) && p.t >= inicio - TOLERANCIA_PARADA && p.t < fin + TOLERANCIA_PARADA,
  );
}

/** Segundos antes y después de una jugada que entran en su clip. */
export const ANTES_S = 8;
export const DESPUES_S = 4;

/** Tramo del clip de una jugada en el instante t (sin pasarse de la duración de la parte). */
export function tramoDeJugada(
  t: number,
  duracion: number | null | undefined,
): { inicio: number; fin: number } {
  return {
    inicio: Math.max(0, t - ANTES_S),
    fin: Math.min(duracion ?? Infinity, t + DESPUES_S),
  };
}
