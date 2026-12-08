import { distanciaRasgo, hexARgb, kMedias, PESOS_RASGO, rasgo, type RGB } from "./color";

export type EquipoVisto = "nosotros" | "rival" | "portero" | "otro";

export interface Colores {
  readonly nosotros: string;
  readonly rival: string;
  readonly portero: string;
}

export interface ModeloEquipos {
  readonly centros: readonly RGB[];
  readonly equipos: readonly EquipoVisto[];
}

type Vec = readonly [number, number, number];
const resta = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const media = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const punto = (a: Vec, b: Vec) =>
  a[0] * b[0] * PESOS_RASGO[0] ** 2 +
  a[1] * b[1] * PESOS_RASGO[1] ** 2 +
  a[2] * b[2] * PESOS_RASGO[2] ** 2;

/**
 * Agrupa los colores de camiseta vistos (k-medias mirando sobre todo el matiz) y decide qué
 * grupo es cada equipo. Los dos grupos más grandes son los equipos. En el vídeo los colores salen
 * apagados (el rojo puede parecer granate grisáceo), así que no se comparan con los elegidos tal
 * cual sino en relación: el grupo que se diferencia del otro «como» mi color se diferencia del
 * rival es mi equipo. El portero: el grupo restante que se aparta de los equipos en la dirección
 * del color elegido para él. El resto, «otro» (árbitro, público…).
 */
export function aprenderEquipos(colores: readonly RGB[], ref: Colores): ModeloEquipos {
  const { centros, tamanos } = kMedias(colores, 4, 20, distanciaRasgo);
  if (centros.length < 2) return { centros, equipos: centros.map(() => "otro") };
  const [a, b] = parejaDeEquipos(centros, tamanos);
  const n = rasgo(hexARgb(ref.nosotros));
  const r = rasgo(hexARgb(ref.rival));
  const p = rasgo(hexARgb(ref.portero));
  const ca = rasgo(centros[a]!);
  const cb = rasgo(centros[b]!);
  const aEsNuestro = punto(resta(ca, cb), resta(n, r)) >= 0;
  const equipos: EquipoVisto[] = centros.map(() => "otro");
  equipos[a] = aEsNuestro ? "nosotros" : "rival";
  equipos[b] = aEsNuestro ? "rival" : "nosotros";
  // Un equipo puede salir partido en dos grupos (sol y sombra): se une al suyo si está cerca.
  // Del resto, el portero es el que se aparta de los equipos en la dirección de su color.
  const haciaPortero = resta(p, media(n, r));
  const centroEquipos = media(ca, cb);
  const total = tamanos.reduce((s, x) => s + x, 0);
  let mejor = -1;
  let mejorCos = 0.6;
  centros.forEach((c, i) => {
    if (i === a || i === b) return;
    const da = distanciaRasgo(c, centros[a]!);
    const db = distanciaRasgo(c, centros[b]!);
    if (Math.min(da, db) < CORTE) {
      equipos[i] = da <= db ? equipos[a]! : equipos[b]!;
      return;
    }
    // Un portero es uno entre ~14 en el campo: un grupo grande no puede ser el portero.
    if (tamanos[i]! < Math.max(2, total * 0.01) || tamanos[i]! > total * 0.08) return;
    const d = resta(rasgo(c), centroEquipos);
    const cos =
      punto(d, haciaPortero) / Math.sqrt(punto(d, d) * punto(haciaPortero, haciaPortero) || 1);
    if (cos > mejorCos) {
      mejorCos = cos;
      mejor = i;
    }
  });
  if (mejor >= 0) equipos[mejor] = "portero";
  return { centros, equipos };
}

/** Distancia (en rasgo) a partir de la cual dos colores ya no son del mismo equipo. */
const CORTE = 30;

/**
 * Los dos grupos que son los equipos: entre los grandes (≥ 15 % de los colores), la pareja más
 * distinta, pesando también su tamaño (los raros —árbitro, portero, público— son pocos).
 */
function parejaDeEquipos(centros: readonly RGB[], tamanos: readonly number[]): [number, number] {
  const total = tamanos.reduce((s, x) => s + x, 0);
  const porTamano = centros.map((_, i) => i).sort((x, y) => tamanos[y]! - tamanos[x]!);
  let grandes = porTamano.filter((i) => tamanos[i]! >= total * 0.15);
  if (grandes.length < 2) grandes = porTamano.slice(0, 2);
  let mejor: [number, number] = [grandes[0]!, grandes[1]!];
  let mejorPuntos = -1;
  for (let x = 0; x < grandes.length; x++) {
    for (let y = x + 1; y < grandes.length; y++) {
      const i = grandes[x]!;
      const j = grandes[y]!;
      const puntos =
        distanciaRasgo(centros[i]!, centros[j]!) * Math.sqrt(Math.min(tamanos[i]!, tamanos[j]!));
      if (puntos > mejorPuntos) {
        mejorPuntos = puntos;
        mejor = [i, j];
      }
    }
  }
  return mejor;
}

/** Equipo de un color de camiseta: el grupo más parecido; si no se parece a ninguno, «otro». */
export function clasificarColor(c: RGB, m: ModeloEquipos): EquipoVisto {
  let j = -1;
  let dMin = Infinity;
  m.centros.forEach((x, i) => {
    const d = distanciaRasgo(c, x);
    if (d < dMin) {
      dMin = d;
      j = i;
    }
  });
  return j < 0 || dMin > 80 ? "otro" : m.equipos[j]!;
}
