import type { Evento, Parte, TipoEvento } from "../partidos/partido";
import type { FotogramaVisto } from "./interpretar";

/**
 * «Posibles córners, tiros y goles»: la IA no ve el balón lo bastante para detectarlos, pero hay
 * pistas en cómo están colocados los jugadores (en un córner se ven pocos y muy juntos) y en cómo
 * se mueve la cámara. Con esas pistas propone momentos y Darío los confirma (✓) o los descarta
 * (×); con sus marcas y sus respuestas se vuelve a entrenar (regresión logística) en su equipo.
 */
export type TipoPosible = "corner" | "tiro" | "gol";
export const TIPOS_POSIBLES: readonly TipoPosible[] = ["corner", "tiro", "gol"];

/** Qué jugadas de la botonera cuentan como cada tipo. */
export const GRUPO: Record<TipoPosible, readonly TipoEvento[]> = {
  corner: ["corner", "cornerRival"],
  tiro: ["tiroPuerta", "tiroFuera", "parada", "tiroRivalFuera"],
  gol: ["gol", "golRival"],
};
export function tipoPosibleDe(tipo: TipoEvento): TipoPosible | null {
  return TIPOS_POSIBLES.find((g) => GRUPO[g].includes(tipo)) ?? null;
}

export interface ModeloPosibles {
  readonly version: 1;
  /** Ejemplos con los que se entrenó cada tipo (para saber cuánto fiarse). */
  readonly ejemplos: Record<TipoPosible, number>;
  readonly pesos: Record<TipoPosible, { readonly b: number; readonly w: readonly number[] }>;
}

/** Ventanas (s) alrededor de cada momento en las que se mira cada rasgo. */
export const VENTANAS: readonly (readonly [number, number])[] = [
  [-20, -12],
  [-12, -6],
  [-6, -2],
  [-2, 2],
  [2, 6],
  [6, 12],
  [12, 25],
  [25, 45],
];
export const N_RASGOS = 6;

/**
 * Rasgos de un fotograma: personas vistas, cuántas hay como mucho en un 12 % del ancho
 * (amontonadas), lo repartidas que están, a qué altura de la imagen tienen los pies, si se ve el
 * balón en la mitad de arriba y cuánto ha girado la cámara desde el anterior.
 */
export function rasgosDeFotograma(f: FotogramaVisto, previo?: FotogramaVisto): number[] {
  const xs = f.personas.map((p) => p.x);
  const n = xs.length;
  let amontonados = 0;
  for (const c of xs) {
    let k = 0;
    for (const x of xs) if (x > c - 0.06 && x < c + 0.06) k++;
    amontonados = Math.max(amontonados, k);
  }
  const media = n ? xs.reduce((s, x) => s + x, 0) / n : 0;
  const dispersion = n > 1 ? Math.sqrt(xs.reduce((s, x) => s + (x - media) ** 2, 0) / n) : 0;
  const pies = n ? f.personas.reduce((s, p) => s + p.y + p.alto / 2, 0) / n : 0;
  const balon = f.balon && f.balon.y < 0.5 ? 1 : 0;
  const giro = previo ? Math.abs((f.giro ?? 0) - (previo.giro ?? 0)) : 0;
  return [n, amontonados, dispersion, pies, balon, giro];
}

/**
 * Una fila de rasgos por segundo de la parte: la media de cada rasgo en cada ventana, en
 * desviaciones respecto a la parte entera (así vale para cámaras y partidos distintos).
 */
export function matrizDeRasgos(fotogramas: readonly FotogramaVisto[]): {
  t: number[];
  x: number[][];
} {
  const filas = fotogramas.map((f, i) => rasgosDeFotograma(f, fotogramas[i - 1]));
  const ts = fotogramas.map((f) => f.t);
  const fin = ts.length ? Math.floor(ts[ts.length - 1]!) : -1;
  const t = Array.from({ length: fin + 1 }, (_, i) => i);
  const x = t.map(() => new Array<number>(N_RASGOS * VENTANAS.length).fill(0));
  for (let c = 0; c < N_RASGOS; c++) {
    const col = filas.map((r) => r[c]!);
    const mu = col.length ? col.reduce((s, v) => s + v, 0) / col.length : 0;
    const sd = Math.sqrt(col.reduce((s, v) => s + (v - mu) ** 2, 0) / (col.length || 1)) || 1e-9;
    const acum = [0];
    for (const v of col) acum.push(acum[acum.length - 1]! + v);
    const indice = (s: number) => {
      // primer fotograma con tiempo ≥ s
      let lo = 0;
      let hi = ts.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (ts[m]! < s) lo = m + 1;
        else hi = m;
      }
      return lo;
    };
    VENTANAS.forEach(([a, b], k) => {
      t.forEach((s, fila) => {
        const i = indice(s + a);
        const j = indice(s + b);
        const m = j > i ? (acum[j]! - acum[i]!) / (j - i) : mu;
        x[fila]![c * VENTANAS.length + k] = (m - mu) / sd;
      });
    });
  }
  return { t, x };
}

const sigmoide = (z: number) => 1 / (1 + Math.exp(-z));
const puntuar = (p: { b: number; w: readonly number[] }, fila: readonly number[]) =>
  fila.reduce((s, v, i) => s + v * (p.w[i] ?? 0), p.b);

export interface Posible {
  readonly parte: Parte;
  readonly t: number;
  readonly tipo: TipoPosible;
  /** 0–1: lo seguro que está (solo para ordenar). */
  readonly confianza: number;
}

/** Cuántos propone por minuto de cada tipo (con su cámara salía el doble de los que hubo). */
export const RITMO: Record<TipoPosible, number> = { corner: 0.34, tiro: 0.45, gol: 0.11 };

/**
 * Los momentos más probables de cada tipo en una parte, separados al menos 20 s, sin los que ya
 * están marcados (±10 s, mismo tipo) ni los que Darío descartó.
 */
export function proponer(
  parte: Parte,
  fotogramas: readonly FotogramaVisto[],
  modelo: ModeloPosibles,
  marcadas: readonly Pick<Evento, "parte" | "t" | "tipo">[],
  descartadas: readonly { parte: Parte; t: number; tipo: TipoEvento }[],
  tipos: readonly TipoPosible[] = ["corner", "tiro"],
): Posible[] {
  const { t, x } = matrizDeRasgos(fotogramas);
  if (t.length < 30) return [];
  const minutos = t.length / 60;
  const fuera = (tipo: TipoPosible, s: number) =>
    [...marcadas, ...descartadas].some(
      (e) => e.parte === parte && tipoPosibleDe(e.tipo) === tipo && Math.abs(e.t - s) <= 10,
    );
  const salida: Posible[] = [];
  for (const tipo of tipos) {
    const p = modelo.pesos[tipo];
    const puntos = x.map((fila) => puntuar(p, fila));
    const orden = t.map((_, i) => i).sort((a, b) => puntos[b]! - puntos[a]!);
    const k = Math.max(1, Math.round(RITMO[tipo] * minutos));
    const elegidos: number[] = [];
    for (const i of orden) {
      if (elegidos.length >= k) break;
      const s = t[i]!;
      if (s < 5 || s > t.length - 5) continue;
      if (elegidos.some((j) => Math.abs(t[j]! - s) <= 20)) continue;
      // Uno ya marcado o descartado ocupa su sitio, pero no se vuelve a proponer.
      elegidos.push(i);
    }
    for (const i of elegidos) {
      if (fuera(tipo, t[i]!)) continue;
      salida.push({ parte, t: t[i]!, tipo, confianza: sigmoide(puntos[i]!) });
    }
  }
  return salida.sort((a, b) => a.t - b.t);
}

export interface DatosEntreno {
  readonly fotogramas: readonly FotogramaVisto[];
  /** Momentos que sí eran (sus marcas de la botonera o las ✓). */
  readonly si: readonly number[];
  /** Momentos que la IA propuso y Darío descartó. */
  readonly no: readonly number[];
}

/**
 * Vuelve a entrenar un tipo con las partes vistas y marcadas: regresión logística que parte del
 * modelo actual y no se aleja mucho de él (con pocos ejemplos, lo nuevo pesa poco). Los
 * descartes pesan el triple que un momento cualquiera.
 */
export function entrenarTipo(
  datos: readonly DatosEntreno[],
  base: { b: number; w: readonly number[] },
  opciones: { vueltas?: number; tasa?: number; ancla?: number } = {},
): { b: number; w: number[]; ejemplos: number } {
  const X: number[][] = [];
  const y: number[] = [];
  const peso: number[] = [];
  let positivos = 0;
  for (const d of datos) {
    const { t, x } = matrizDeRasgos(d.fotogramas);
    t.forEach((s, i) => {
      const si = d.si.some((v) => Math.abs(v - s) <= 3);
      const no = d.no.some((v) => Math.abs(v - s) <= 3);
      if (!si && d.si.some((v) => Math.abs(v - s) <= 10)) return; // cerca de uno bueno: dudoso
      X.push(x[i]!);
      y.push(si ? 1 : 0);
      peso.push(no ? 3 : 1);
      if (si) positivos++;
    });
  }
  const ejemplos = datos.reduce((s, d) => s + d.si.length, 0);
  if (X.length === 0 || positivos === 0) return { b: base.b, w: [...base.w], ejemplos };
  const neg = X.length - positivos;
  const pesoPos = neg / positivos;
  for (let i = 0; i < y.length; i++) if (y[i] === 1) peso[i] = pesoPos;
  const vueltas = opciones.vueltas ?? 300;
  const tasa = opciones.tasa ?? 0.1;
  const ancla = opciones.ancla ?? 20;
  const w = [...base.w];
  let b = base.b;
  const n = X.length;
  for (let v = 0; v < vueltas; v++) {
    const gw = new Array<number>(w.length).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      const fila = X[i]!;
      let z = b;
      for (let k = 0; k < w.length; k++) z += fila[k]! * w[k]!;
      const g = (sigmoide(z) - y[i]!) * peso[i]!;
      for (let k = 0; k < w.length; k++) gw[k]! += g * fila[k]!;
      gb += g;
    }
    for (let k = 0; k < w.length; k++) {
      w[k] = w[k]! - tasa * (gw[k]! / n + (ancla * (w[k]! - (base.w[k] ?? 0))) / n);
    }
    b -= (tasa * gb) / n;
  }
  return { b, w, ejemplos };
}
