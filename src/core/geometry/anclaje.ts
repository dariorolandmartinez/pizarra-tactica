import type { Elemento, Flecha } from "../model/pizarra";
import type { Vec2 } from "./vec";

/**
 * Flechas pegadas a jugadores (o al balón): una flecha puede guardar el id del elemento donde
 * empieza (`desdeId`) y donde acaba (`hastaId`). En cada momento (paso, animación, vídeo) sus
 * extremos se calculan con la posición de ese elemento, saliendo del borde de la ficha, y la
 * curva se mueve con ellos (gira y se estira igual que el segmento).
 *
 * Los `desde`/`hasta` guardados son el centro del elemento cuando se pegó (o se editó por última
 * vez): sirven de referencia para la curva y de respaldo si el elemento ya no existe.
 */

/** Radio de la ficha en metros (el mismo que pintan `render/pintores`: 1,6 m y 0,75 m). */
const RADIO_M: Partial<Record<Elemento["tipo"], number>> = { jugador: 1.6, balon: 0.75 };

/** Solo se pegan flechas a jugadores (porteros incluidos) y al balón. */
export function esAnclable(e: Pick<Elemento, "tipo">): boolean {
  return RADIO_M[e.tipo] !== undefined;
}

export function radioAncla(e: Pick<Elemento, "tipo" | "escala">, factor: number): number {
  return (RADIO_M[e.tipo] ?? 0) * factor * (e.escala || 1);
}

export interface PuntoAncla {
  readonly x: number;
  readonly y: number;
  /** Radio de la ficha (m): la flecha sale de su borde. */
  readonly radio: number;
}

/**
 * El elemento anclable que hay bajo un punto: el más cercano cuyo centro está a menos de su
 * radio más la holgura (para el dedo). Null si no hay ninguno.
 */
export function anclaEn(
  p: Vec2,
  candidatos: readonly (PuntoAncla & { readonly id: string })[],
  holgura = 0,
): string | null {
  let mejor: string | null = null;
  let dMin = Infinity;
  for (const c of candidatos) {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d <= c.radio + holgura && d < dMin) {
      dMin = d;
      mejor = c.id;
    }
  }
  return mejor;
}

/** Lleva el control de la curva del segmento a→b al segmento a2→b2 (gira y escala con él). */
function moverControl(a: Vec2, b: Vec2, c: Vec2, a2: Vec2, b2: Vec2): Vec2 {
  const u = { x: b.x - a.x, y: b.y - a.y };
  const l2 = u.x * u.x + u.y * u.y;
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const m2 = { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 };
  if (l2 < 1e-9) return { x: c.x + m2.x - m.x, y: c.y + m2.y - m.y };
  const r = { x: c.x - m.x, y: c.y - m.y };
  const al = (r.x * u.x + r.y * u.y) / l2; // a lo largo
  const be = (r.y * u.x - r.x * u.y) / l2; // de lado
  const u2 = { x: b2.x - a2.x, y: b2.y - a2.y };
  return { x: m2.x + al * u2.x - be * u2.y, y: m2.y + al * u2.y + be * u2.x };
}

/** Avanza `d` metros desde `p` hacia `hacia` (sin pasarse de él). */
function avanzar(p: Vec2, hacia: Vec2, d: number): Vec2 {
  const dx = hacia.x - p.x;
  const dy = hacia.y - p.y;
  const l = Math.hypot(dx, dy);
  if (l < 1e-9) return p;
  const k = Math.min(d, l * 0.45) / l;
  return { x: p.x + dx * k, y: p.y + dy * k };
}

/**
 * La flecha con sus extremos donde están ahora los elementos a los que está pegada. Si no está
 * pegada (o el elemento ya no existe), se devuelve tal cual.
 */
export function resolverFlecha(
  f: Flecha,
  posicion: (id: string) => PuntoAncla | undefined,
): Flecha {
  if (!f.desdeId && !f.hastaId) return f;
  const a = f.desdeId ? posicion(f.desdeId) : undefined;
  const b = f.hastaId ? posicion(f.hastaId) : undefined;
  if (!a && !b) return f;
  const centroA = a ? { x: a.x, y: a.y } : f.desde;
  const centroB = b ? { x: b.x, y: b.y } : f.hasta;
  const control = f.control
    ? moverControl(f.desde, f.hasta, f.control, centroA, centroB)
    : undefined;
  // Si las dos fichas se tocan, no se recorta (la flecha se daría la vuelta).
  const lejos =
    Math.hypot(centroB.x - centroA.x, centroB.y - centroA.y) > (a?.radio ?? 0) + (b?.radio ?? 0);
  const desde = a && lejos ? avanzar(centroA, control ?? centroB, a.radio) : centroA;
  const hasta = b && lejos ? avanzar(centroB, control ?? centroA, b.radio) : centroB;
  return { ...f, desde, hasta, ...(control ? { control } : {}) };
}

/** Elementos anclables de un momento con su posición y radio (para `anclaEn`). */
export function candidatosAncla(
  elementos: readonly Elemento[],
  posiciones: ReadonlyMap<string, { readonly x: number; readonly y: number }>,
  factor: number,
): (PuntoAncla & { readonly id: string })[] {
  return elementos.filter(esAnclable).flatMap((e) => {
    const q = posiciones.get(e.id);
    return q ? [{ id: e.id, x: q.x, y: q.y, radio: radioAncla(e, factor) }] : [];
  });
}

/**
 * Cambios al soltar las asas de una flecha. `vista` es la flecha como se ve (ya resuelta) y
 * `trazo` el nuevo dibujo. Un extremo que no se ha movido sigue pegado; uno que se ha movido se
 * pega a lo que haya debajo (con su centro) o queda suelto. Lo guardado vuelve a ser el centro de
 * cada elemento pegado, así la curva se queda tal como se ve.
 */
export function cambiosAlEditar(
  f: Flecha,
  vista: Flecha,
  trazo: { readonly desde: Vec2; readonly hasta: Vec2; readonly control?: Vec2 },
  candidatos: readonly (PuntoAncla & { readonly id: string })[],
  holgura: number,
): Partial<Omit<Flecha, "id">> {
  const centro = (id: string | undefined) => candidatos.find((c) => c.id === id);
  const extremo = (id: string | undefined, antes: Vec2, ahora: Vec2) => {
    const movido = Math.hypot(ahora.x - antes.x, ahora.y - antes.y) > 1e-6;
    const nuevoId = movido ? anclaEn(ahora, candidatos, holgura) : (id ?? null);
    const c = nuevoId ? centro(nuevoId) : undefined;
    return c ? { id: c.id, punto: { x: c.x, y: c.y } } : { id: undefined, punto: ahora };
  };
  const a = extremo(f.desdeId, vista.desde, trazo.desde);
  const b = extremo(f.hastaId, vista.hasta, trazo.hasta);
  return {
    desde: a.punto,
    hasta: b.punto,
    control: trazo.control,
    desdeId: a.id,
    hastaId: b.id,
  };
}

/** La flecha suelta tal como se ve ahora (sin anclas). */
export function soltarFlecha(vista: Flecha): Partial<Omit<Flecha, "id">> {
  return {
    desde: vista.desde,
    hasta: vista.hasta,
    control: vista.control,
    desdeId: undefined,
    hastaId: undefined,
  };
}
