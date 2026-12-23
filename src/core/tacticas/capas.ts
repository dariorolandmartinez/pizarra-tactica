import type { Vec2 } from "../geometry/vec";
import { marcasDe, type Pizarra } from "../model/pizarra";

/**
 * Capas tácticas automáticas: se calculan con las posiciones de cada momento (paso o instante
 * de la animación), así se mueven solas con los jugadores.
 */
export interface CapasActivas {
  readonly bloque?: boolean;
  readonly ultimoDefensor?: boolean;
  readonly carriles?: boolean;
  readonly espacios?: boolean;
}
export type NombreCapa = keyof CapasActivas;
export const CAPAS: readonly { readonly id: NombreCapa; readonly nombre: string }[] = [
  { id: "bloque", nombre: "Bloque" },
  { id: "ultimoDefensor", nombre: "Último defensor" },
  { id: "carriles", nombre: "Carriles" },
  { id: "espacios", nombre: "Espacios" },
];

export const hayCapas = (c: CapasActivas | undefined): boolean =>
  !!c && CAPAS.some(({ id }) => c[id]);

/** Un jugador en un momento: dónde está y de qué color es. */
export interface JugadorEnCampo {
  readonly id: string;
  readonly color: string;
  readonly x: number;
  readonly y: number;
}

/** Jugadores (no material ni balón) con su posición en ese momento. */
export function jugadoresEn(
  doc: Pick<Pizarra, "elementos">,
  posiciones: ReadonlyMap<string, Vec2>,
): JugadorEnCampo[] {
  const out: JugadorEnCampo[] = [];
  for (const e of doc.elementos) {
    if (e.tipo !== "jugador") continue;
    const p = posiciones.get(e.id);
    if (p) out.push({ id: e.id, color: e.color.toLowerCase(), x: p.x, y: p.y });
  }
  return out;
}

/** Un equipo = un color con 3 jugadores o más (porteros y comodines sueltos no cuentan). */
export interface Equipo {
  readonly color: string;
  readonly jugadores: readonly JugadorEnCampo[];
}

export const MIN_EQUIPO = 3;

export function equipos(jugadores: readonly JugadorEnCampo[]): Equipo[] {
  const porColor = new Map<string, JugadorEnCampo[]>();
  for (const j of jugadores) porColor.set(j.color, [...(porColor.get(j.color) ?? []), j]);
  return [...porColor]
    .filter(([, js]) => js.length >= MIN_EQUIPO)
    .map(([color, js]) => ({ color, jugadores: js }))
    .sort((a, b) => b.jugadores.length - a.jugadores.length);
}

const cruz = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Envolvente convexa (cadena monótona). Con menos de 3 puntos no alineados, la lista vacía. */
export function envolvente(puntos: readonly Vec2[]): Vec2[] {
  const p = [...puntos].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return [];
  const abajo: Vec2[] = [];
  for (const q of p) {
    while (abajo.length >= 2 && cruz(abajo.at(-2)!, abajo.at(-1)!, q) <= 1e-9) abajo.pop();
    abajo.push(q);
  }
  const arriba: Vec2[] = [];
  for (const q of [...p].reverse()) {
    while (arriba.length >= 2 && cruz(arriba.at(-2)!, arriba.at(-1)!, q) <= 1e-9) arriba.pop();
    arriba.push(q);
  }
  const casco = [...abajo.slice(0, -1), ...arriba.slice(0, -1)];
  return casco.length >= 3 ? casco : [];
}

export interface Bloque {
  readonly color: string;
  readonly contorno: readonly Vec2[];
  /** A lo ancho del campo (m). */
  readonly ancho: number;
  /** A lo largo del campo, de la primera a la última línea (m). */
  readonly largo: number;
  readonly centro: Vec2;
}

export function bloqueDe(e: Equipo): Bloque | null {
  const contorno = envolvente(e.jugadores);
  if (contorno.length < 3) return null;
  const xs = e.jugadores.map((j) => j.x);
  const ys = e.jugadores.map((j) => j.y);
  return {
    color: e.color,
    contorno,
    ancho: Math.max(...ys) - Math.min(...ys),
    largo: Math.max(...xs) - Math.min(...xs),
    centro: {
      x: xs.reduce((s, v) => s + v, 0) / xs.length,
      y: ys.reduce((s, v) => s + v, 0) / ys.length,
    },
  };
}

const media = (xs: readonly number[]) => xs.reduce((s, v) => s + v, 0) / Math.max(1, xs.length);

/**
 * Qué portería defiende cada equipo (x = 0 o x = largo). Con dos equipos, el que está más cerca
 * de una portería defiende esa y el otro la contraria; un equipo solo, la más cercana.
 */
export function porteriaQueDefiende(lista: readonly Equipo[], largo: number): Map<string, number> {
  const out = new Map<string, number>();
  const [a, b] = lista;
  if (a && b) {
    const xa = media(a.jugadores.map((j) => j.x));
    const xb = media(b.jugadores.map((j) => j.x));
    out.set(a.color, xa >= xb ? largo : 0);
    out.set(b.color, xa >= xb ? 0 : largo);
  }
  for (const e of lista) {
    if (out.has(e.color)) continue;
    out.set(e.color, media(e.jugadores.map((j) => j.x)) >= largo / 2 ? largo : 0);
  }
  return out;
}

/** Línea del último defensor de cada equipo: la x del jugador más cercano a su portería. */
export interface LineaDefensa {
  readonly color: string;
  readonly x: number;
  /** Portería que defiende (para saber hacia dónde poner la etiqueta). */
  readonly defiende: number;
}

export function lineasUltimoDefensor(lista: readonly Equipo[], largo: number): LineaDefensa[] {
  const defiende = porteriaQueDefiende(lista, largo);
  return lista.map((e) => {
    const d = defiende.get(e.color) ?? 0;
    const xs = e.jugadores.map((j) => j.x);
    return { color: e.color, x: d > 0 ? Math.max(...xs) : Math.min(...xs), defiende: d };
  });
}

/**
 * Los 5 carriles (bandas, interiores y centro): separaciones a lo ancho por el borde del área
 * grande y del área pequeña; en un espacio libre, cinco partes iguales.
 */
export function carriles(doc: Pick<Pizarra, "campo">): number[] {
  const { ancho } = doc.campo;
  const { medidas, marcas } = marcasDe(doc.campo);
  if (!marcas) return [1, 2, 3, 4].map((k) => (ancho * k) / 5);
  const g = (ancho - medidas.areaGrandeAncho) / 2;
  const p = (ancho - medidas.areaPequenaAncho) / 2;
  return [g, p, ancho - p, ancho - g];
}

/** Recorta un polígono convexo con el semiplano a·p ≤ c (Sutherland–Hodgman). */
function recortar(poligono: readonly Vec2[], a: Vec2, c: number): Vec2[] {
  const dentro = (p: Vec2) => a.x * p.x + a.y * p.y <= c + 1e-9;
  const out: Vec2[] = [];
  for (let i = 0; i < poligono.length; i++) {
    const p = poligono[i]!;
    const q = poligono[(i + 1) % poligono.length]!;
    const pd = dentro(p);
    const qd = dentro(q);
    if (pd) out.push(p);
    if (pd !== qd) {
      const fp = a.x * p.x + a.y * p.y - c;
      const fq = a.x * q.x + a.y * q.y - c;
      const t = fp / (fp - fq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out;
}

/** El trozo de campo más cerca de cada jugador que de ningún otro (diagrama de Voronoi). */
export interface Celda {
  readonly id: string;
  readonly color: string;
  readonly poligono: readonly Vec2[];
}

export function espacios(
  jugadores: readonly JugadorEnCampo[],
  rect: { x0: number; y0: number; x1: number; y1: number },
): Celda[] {
  const base: Vec2[] = [
    { x: rect.x0, y: rect.y0 },
    { x: rect.x1, y: rect.y0 },
    { x: rect.x1, y: rect.y1 },
    { x: rect.x0, y: rect.y1 },
  ];
  const celdas: Celda[] = [];
  for (const j of jugadores) {
    let poligono: Vec2[] = base;
    for (const o of jugadores) {
      if (o === j || (Math.abs(o.x - j.x) < 1e-6 && Math.abs(o.y - j.y) < 1e-6)) continue;
      // Más cerca de j que de o: (o − j)·p ≤ (|o|² − |j|²) / 2
      const a = { x: o.x - j.x, y: o.y - j.y };
      const c = (o.x * o.x + o.y * o.y - j.x * j.x - j.y * j.y) / 2;
      poligono = recortar(poligono, a, c);
      if (poligono.length < 3) break;
    }
    if (poligono.length >= 3) celdas.push({ id: j.id, color: j.color, poligono });
  }
  return celdas;
}

/** Todo lo que hay que pintar de las capas activas en un momento. */
export interface CapasCalculadas {
  readonly bloques: readonly Bloque[];
  readonly lineas: readonly LineaDefensa[];
  readonly carriles: readonly number[];
  readonly celdas: readonly Celda[];
  /** Dónde están los jugadores (para no tapar a nadie con las etiquetas). */
  readonly puntos: readonly Vec2[];
}

export function calcularCapas(
  doc: Pick<Pizarra, "elementos" | "campo" | "capas">,
  posiciones: ReadonlyMap<string, Vec2>,
): CapasCalculadas {
  const c = doc.capas ?? {};
  const jugadores = c.bloque || c.ultimoDefensor || c.espacios ? jugadoresEn(doc, posiciones) : [];
  const lista = c.bloque || c.ultimoDefensor ? equipos(jugadores) : [];
  const conPorterias = marcasDe(doc.campo).marcas;
  return {
    bloques: c.bloque ? lista.map(bloqueDe).filter((b): b is Bloque => !!b) : [],
    lineas: c.ultimoDefensor && conPorterias ? lineasUltimoDefensor(lista, doc.campo.largo) : [],
    carriles: c.carriles ? carriles(doc) : [],
    celdas: c.espacios
      ? espacios(jugadores, { x0: 0, y0: 0, x1: doc.campo.largo, y1: doc.campo.ancho })
      : [],
    puntos: c.bloque || c.ultimoDefensor ? jugadores.map(({ x, y }) => ({ x, y })) : [],
  };
}
