import type { Vec2 } from "./vec";

export interface Trazo {
  readonly desde: Vec2;
  readonly hasta: Vec2;
  readonly control?: Vec2;
}

/** Punto de la curva (cuadrática o recta) en t ∈ [0, 1]. */
export function puntoEn(f: Trazo, t: number): Vec2 {
  const c = f.control ?? { x: (f.desde.x + f.hasta.x) / 2, y: (f.desde.y + f.hasta.y) / 2 };
  const u = 1 - t;
  return {
    x: u * u * f.desde.x + 2 * u * t * c.x + t * t * f.hasta.x,
    y: u * u * f.desde.y + 2 * u * t * c.y + t * t * f.hasta.y,
  };
}

/** Punto medio de la curva: donde se dibuja el asa para curvarla. */
export function puntoMedio(f: Trazo): Vec2 {
  return puntoEn(f, 0.5);
}

/** Punto de control para que la curva pase por `medio` en t = 0,5. */
export function controlDesdeMedio(desde: Vec2, hasta: Vec2, medio: Vec2): Vec2 {
  return { x: 2 * medio.x - (desde.x + hasta.x) / 2, y: 2 * medio.y - (desde.y + hasta.y) / 2 };
}

/** Puntos de la curva muestreada (incluye extremos). */
export function muestrear(f: Trazo, n = 32): Vec2[] {
  if (!f.control) return [f.desde, f.hasta];
  return Array.from({ length: n + 1 }, (_, i) => puntoEn(f, i / n));
}

export function longitud(puntos: readonly Vec2[]): number {
  let l = 0;
  for (let i = 1; i < puntos.length; i++) {
    const a = puntos[i - 1]!;
    const b = puntos[i]!;
    l += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return l;
}

/** Recorta la polilínea para que termine `recorte` metros antes (deja sitio a la punta). */
export function recortarFinal(puntos: readonly Vec2[], recorte: number): Vec2[] {
  if (recorte <= 0 || puntos.length < 2) return [...puntos];
  const out = [...puntos];
  let quedan = recorte;
  while (out.length >= 2) {
    const b = out[out.length - 1]!;
    const a = out[out.length - 2]!;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (seg > quedan) {
      const u = (seg - quedan) / seg;
      out[out.length - 1] = { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
      return out;
    }
    quedan -= seg;
    out.pop();
  }
  return out;
}

/** Recorta la polilínea para que empiece `recorte` metros después (sitio para una punta inicial). */
export function recortarInicio(puntos: readonly Vec2[], recorte: number): Vec2[] {
  return recortarFinal([...puntos].reverse(), recorte).reverse();
}

/** Dirección (unitaria) hacia fuera en el inicio de la curva. */
export function direccionInicial(f: Trazo): Vec2 {
  const a = f.control ?? f.hasta;
  const dx = f.desde.x - a.x;
  const dy = f.desde.y - a.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

/** Punto de control para curvar una flecha recta hacia un lado (un 20 % de su largo). */
export function controlCurvaPorDefecto(desde: Vec2, hasta: Vec2): Vec2 {
  const dx = hasta.x - desde.x;
  const dy = hasta.y - desde.y;
  const medio = { x: (desde.x + hasta.x) / 2 - dy * 0.2, y: (desde.y + hasta.y) / 2 + dx * 0.2 };
  return controlDesdeMedio(desde, hasta, medio);
}

/** Dirección (unitaria) al final de la curva. */
export function direccionFinal(f: Trazo): Vec2 {
  const a = f.control ?? f.desde;
  const dx = f.hasta.x - a.x;
  const dy = f.hasta.y - a.y;
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

/** Triángulo de la punta: [vértice, ala izquierda, ala derecha]. */
export function punta(fin: Vec2, dir: Vec2, largo: number, ancho: number): [Vec2, Vec2, Vec2] {
  const base = { x: fin.x - dir.x * largo, y: fin.y - dir.y * largo };
  const n = { x: -dir.y, y: dir.x };
  return [
    fin,
    { x: base.x + (n.x * ancho) / 2, y: base.y + (n.y * ancho) / 2 },
    { x: base.x - (n.x * ancho) / 2, y: base.y - (n.y * ancho) / 2 },
  ];
}

/**
 * Línea ondulada a lo largo de una polilínea (conducción del balón). Empieza y acaba en la línea
 * para que la punta quede alineada.
 */
export function ondular(puntos: readonly Vec2[], amplitud: number, onda: number): Vec2[] {
  const total = longitud(puntos);
  if (total === 0 || puntos.length < 2) return [...puntos];
  const paso = onda / 12;
  const out: Vec2[] = [];
  let seg = 0;
  let recorrido = 0;
  for (let s = 0; s <= total + 1e-9; s += paso) {
    while (seg < puntos.length - 2) {
      const a = puntos[seg]!;
      const b = puntos[seg + 1]!;
      const l = Math.hypot(b.x - a.x, b.y - a.y);
      if (recorrido + l >= s) break;
      recorrido += l;
      seg += 1;
    }
    const a = puntos[seg]!;
    const b = puntos[seg + 1]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = Math.min(1, (s - recorrido) / l);
    const nx = -(b.y - a.y) / l;
    const ny = (b.x - a.x) / l;
    // Envolvente que lleva la onda a cero en los extremos.
    const env = Math.min(1, s / onda, (total - s) / onda);
    const off = Math.sin((s / onda) * Math.PI * 2) * amplitud * Math.max(0, env);
    out.push({ x: a.x + (b.x - a.x) * u + nx * off, y: a.y + (b.y - a.y) * u + ny * off });
  }
  const ultimo = puntos[puntos.length - 1]!;
  out.push(ultimo);
  return out;
}
