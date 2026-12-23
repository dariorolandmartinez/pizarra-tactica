import { esAnclable, radioAncla, resolverFlecha } from "../geometry/anclaje";
import { puntoDeCarrera } from "../geometry/carrera";
import { posicionEnPaso } from "../model/operaciones";
import {
  factorTamano,
  type DibujoLibre,
  type Flecha,
  type Paso,
  type Pizarra,
  type Texto,
  type Zona,
} from "../model/pizarra";

/**
 * Motor de la animación por pasos. Función pura: la usan la reproducción en pantalla y la
 * exportación a vídeo, así que lo que se ve es lo que se exporta.
 *
 * Línea de tiempo: espera inicial en el paso 1 → transición al paso 2 → espera → … → espera final.
 * Las flechas y textos de un paso se ven mientras se muestra ese paso y se desvanecen durante la
 * transición al siguiente; los del paso siguiente aparecen al final de la transición.
 *
 * Cada elemento puede tener en un paso su carrera propia (Fase E): curva, retardo y duración. Si
 * alguno sale tarde o tarda más que el paso, la transición se alarga hasta que llega el último.
 * Sin esos datos todo se mueve como antes (recto, a la vez, durante la duración del paso).
 */
export interface Tiempos {
  readonly esperaInicial: number;
  readonly espera: number;
  readonly esperaFinal: number;
}

export const TIEMPOS: Tiempos = { esperaInicial: 1, espera: 0.8, esperaFinal: 1.5 };

export interface Tramo {
  readonly tipo: "espera" | "transicion";
  readonly inicio: number;
  readonly fin: number;
  /** En una espera, el paso mostrado; en una transición, el paso de destino. */
  readonly paso: number;
}

/** Cuándo empieza y cuánto tarda en moverse un elemento dentro de la transición hacia `paso`. */
export function tiempoDeCarrera(paso: Paso, id: string): { retardo: number; duracion: number } {
  const o = paso.posiciones[id];
  return { retardo: o?.retardo ?? 0, duracion: o?.duracion ?? paso.duracion };
}

/** Duración real de la transición hacia un paso: la del paso o lo que tarde el último en llegar. */
export function duracionTransicion(paso: Paso): number {
  let fin = paso.duracion;
  for (const o of Object.values(paso.posiciones)) {
    if (o.retardo === undefined && o.duracion === undefined) continue;
    fin = Math.max(fin, (o.retardo ?? 0) + (o.duracion ?? paso.duracion));
  }
  return fin;
}

export function lineaDeTiempo(p: Pick<Pizarra, "pasos">, tiempos: Tiempos = TIEMPOS): Tramo[] {
  const tramos: Tramo[] = [];
  let t = 0;
  const n = p.pasos.length;
  const empujar = (tipo: Tramo["tipo"], dur: number, paso: number) => {
    tramos.push({ tipo, inicio: t, fin: t + dur, paso });
    t += dur;
  };
  empujar("espera", n === 1 ? tiempos.esperaFinal : tiempos.esperaInicial, 0);
  for (let k = 1; k < n; k++) {
    empujar("transicion", duracionTransicion(p.pasos[k]!), k);
    empujar("espera", k === n - 1 ? tiempos.esperaFinal : tiempos.espera, k);
  }
  return tramos;
}

export function duracionTotal(p: Pick<Pizarra, "pasos">, tiempos: Tiempos = TIEMPOS): number {
  return lineaDeTiempo(p, tiempos).at(-1)?.fin ?? 0;
}

/** Instante en que empieza a mostrarse el paso `k` (fin de su transición). */
export function inicioDePaso(
  p: Pick<Pizarra, "pasos">,
  k: number,
  tiempos: Tiempos = TIEMPOS,
): number {
  const tramo = lineaDeTiempo(p, tiempos).find((x) => x.tipo === "espera" && x.paso === k);
  return tramo?.inicio ?? 0;
}

/** Aceleración y frenada suaves (como un jugador que arranca y se detiene). */
export function suavizar(u: number): number {
  const v = Math.min(1, Math.max(0, u));
  return v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2;
}

/** Interpolación de ángulos (grados) por el camino más corto. */
export function lerpAngulo(a: number, b: number, u: number): number {
  const d = ((((b - a) % 360) + 540) % 360) - 180;
  return a + d * u;
}

export interface PosicionAnimada {
  readonly x: number;
  readonly y: number;
  readonly rotacion: number;
}

export interface EstadoAnimado {
  readonly posiciones: ReadonlyMap<string, PosicionAnimada>;
  readonly flechas: ReadonlyArray<{ readonly f: Flecha; readonly alfa: number }>;
  readonly textos: ReadonlyArray<{ readonly t: Texto; readonly alfa: number }>;
  readonly zonas: ReadonlyArray<{ readonly z: Zona; readonly alfa: number }>;
  readonly dibujos: ReadonlyArray<{ readonly d: DibujoLibre; readonly alfa: number }>;
  /** Paso que se está mostrando o al que se va. */
  readonly paso: number;
}

/** Posiciones de todos los elementos en cada paso (se calcula una vez por documento). */
export function posicionesPorPaso(p: Pizarra): Array<Map<string, PosicionAnimada>> {
  return p.pasos.map((_, k) => {
    const m = new Map<string, PosicionAnimada>();
    for (const e of p.elementos) m.set(e.id, posicionEnPaso(p, e, k));
    return m;
  });
}

function alfaDe(
  paso: string | undefined,
  ids: readonly string[],
  k: number,
  u: number,
  transicion: boolean,
): number {
  if (paso === undefined) return 1;
  if (!transicion) return paso === ids[k] ? 1 : 0;
  // Transición hacia k: las del paso anterior se van en la primera mitad; las de k llegan al final.
  if (paso === ids[k - 1]) return Math.max(0, 1 - u * 2);
  if (paso === ids[k]) return Math.max(0, (u - 0.8) / 0.2);
  return 0;
}

/** Estado completo de la escena en el instante `t` (segundos). */
export function estadoAnimado(
  p: Pizarra,
  t: number,
  tiempos: Tiempos = TIEMPOS,
  porPaso: Array<Map<string, PosicionAnimada>> = posicionesPorPaso(p),
): EstadoAnimado {
  const tramos = lineaDeTiempo(p, tiempos);
  const tramo = tramos.find((x) => t < x.fin) ?? tramos.at(-1)!;
  const transicion = tramo.tipo === "transicion" && t < tramo.fin;
  const k = tramo.paso;
  const u = transicion ? (t - tramo.inicio) / (tramo.fin - tramo.inicio) : 1;
  const dentro = t - tramo.inicio;

  const posiciones = new Map<string, PosicionAnimada>();
  const destino = porPaso[k]!;
  const origen = transicion ? porPaso[k - 1]! : destino;
  const paso = p.pasos[k]!;
  for (const e of p.elementos) {
    const a = origen.get(e.id)!;
    const b = destino.get(e.id)!;
    if (!transicion) {
      posiciones.set(e.id, b);
      continue;
    }
    // Cada uno con su retardo y su duración (sin ellos: a la vez, toda la transición).
    const { retardo, duracion } = tiempoDeCarrera(paso, e.id);
    const s = suavizar(duracion > 0 ? (dentro - retardo) / duracion : 1);
    const punto = puntoDeCarrera(a, b, paso.posiciones[e.id]?.curva, s);
    posiciones.set(e.id, { ...punto, rotacion: lerpAngulo(a.rotacion, b.rotacion, s) });
  }
  const ids = p.pasos.map((x) => x.id);
  const flechas = p.flechas
    .map((f) => ({ f, alfa: alfaDe(f.paso, ids, k, u, transicion) }))
    .filter((x) => x.alfa > 0);
  const textos = p.textos
    .map((t2) => ({ t: t2, alfa: alfaDe(t2.paso, ids, k, u, transicion) }))
    .filter((x) => x.alfa > 0);
  const zonas = p.zonas
    .map((z) => ({ z, alfa: alfaDe(z.paso, ids, k, u, transicion) }))
    .filter((x) => x.alfa > 0);
  const dibujos = p.dibujos
    .map((d) => ({ d, alfa: alfaDe(d.paso, ids, k, u, transicion) }))
    .filter((x) => x.alfa > 0);
  return { posiciones, flechas: pegadas(p, posiciones, flechas), textos, zonas, dibujos, paso: k };
}

/** Las flechas pegadas a jugadores, con sus extremos donde están ellos en este momento. */
function pegadas<T extends { readonly f: Flecha }>(
  p: Pizarra,
  posiciones: ReadonlyMap<string, { readonly x: number; readonly y: number }>,
  lista: T[],
): T[] {
  if (!lista.some((x) => x.f.desdeId || x.f.hastaId)) return lista;
  const factor = factorTamano(p.campo);
  const elementos = new Map(p.elementos.map((e) => [e.id, e]));
  const donde = (id: string) => {
    const e = elementos.get(id);
    const q = posiciones.get(id);
    return e && q && esAnclable(e) ? { x: q.x, y: q.y, radio: radioAncla(e, factor) } : undefined;
  };
  return lista.map((x) => ({ ...x, f: resolverFlecha(x.f, donde) }));
}

/** Estado estático de un paso (lo que se ve al editar ese paso o al exportarlo como imagen). */
export function estadoDePaso(p: Pizarra, k: number): EstadoAnimado {
  const idx = Math.min(Math.max(0, k), p.pasos.length - 1);
  const posiciones = new Map<string, PosicionAnimada>();
  for (const e of p.elementos) posiciones.set(e.id, posicionEnPaso(p, e, idx));
  const id = p.pasos[idx]!.id;
  const visible = (o: { paso?: string }) => o.paso === undefined || o.paso === id;
  return {
    posiciones,
    flechas: pegadas(
      p,
      posiciones,
      p.flechas.filter(visible).map((f) => ({ f, alfa: 1 })),
    ),
    textos: p.textos.filter(visible).map((t) => ({ t, alfa: 1 })),
    zonas: p.zonas.filter(visible).map((z) => ({ z, alfa: 1 })),
    dibujos: p.dibujos.filter(visible).map((d) => ({ d, alfa: 1 })),
    paso: idx,
  };
}
