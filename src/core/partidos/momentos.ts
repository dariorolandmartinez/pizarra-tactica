import { ANTES_S, DESPUES_S } from "../clips/clip";
import { describirEvento } from "./estadisticas";
import { EVENTOS, minuto, type Evento } from "./partido";

/**
 * Un «momento» = jugadas seguidas que se ven en el mismo clip (p. ej. una pérdida y la
 * recuperación un segundo después). Se enseñan y se guardan como un solo clip.
 */
export const HUECO_MOMENTO_S = 6;
export const DURACION_MAXIMA_MOMENTO_S = 15;

export function agruparMomentos(jugadas: readonly Evento[]): Evento[][] {
  const orden = [...jugadas].sort(
    (a, b) => a.partidoId.localeCompare(b.partidoId) || a.parte - b.parte || a.t - b.t,
  );
  const momentos: Evento[][] = [];
  for (const e of orden) {
    const actual = momentos[momentos.length - 1];
    const primero = actual?.[0];
    const ultimo = actual?.[actual.length - 1];
    if (
      actual &&
      primero &&
      ultimo &&
      primero.partidoId === e.partidoId &&
      primero.parte === e.parte &&
      e.t - ultimo.t <= HUECO_MOMENTO_S &&
      e.t - primero.t <= DURACION_MAXIMA_MOMENTO_S
    ) {
      actual.push(e);
    } else momentos.push([e]);
  }
  return momentos;
}

/** Tramo del clip de un momento: desde 8 s antes de la primera hasta 4 s después de la última. */
export function tramoDeMomento(
  momento: readonly Evento[],
  duracion: number | null | undefined,
): { inicio: number; fin: number } {
  const t0 = momento[0]?.t ?? 0;
  const t1 = momento[momento.length - 1]?.t ?? t0;
  return { inicio: Math.max(0, t0 - ANTES_S), fin: Math.min(duracion ?? Infinity, t1 + DESPUES_S) };
}

/** «1ª 0:30 · Pérdida → Recuperación» (o la descripción de la jugada si es una sola). */
export function describirMomento(momento: readonly Evento[]): string {
  const [primera] = momento;
  if (!primera) return "";
  if (momento.length === 1) return describirEvento(primera);
  return `${primera.parte}ª ${minuto(primera.t)} · ${momento.map((e) => EVENTOS[e.tipo].nombre).join(" → ")}`;
}
