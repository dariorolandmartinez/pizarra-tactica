import type { Vec2 } from "./vec";

function distanciaASegmento(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Simplifica un trazo a mano alzada (Ramer–Douglas–Peucker): quita los puntos que se desvían
 * menos de `tolerancia` metros, para guardar poco y que la línea quede limpia.
 */
export function simplificar(puntos: readonly Vec2[], tolerancia: number): Vec2[] {
  if (puntos.length <= 2) return [...puntos];
  const conservar = new Array<boolean>(puntos.length).fill(false);
  conservar[0] = true;
  conservar[puntos.length - 1] = true;
  const pila: Array<[number, number]> = [[0, puntos.length - 1]];
  while (pila.length) {
    const [i, j] = pila.pop()!;
    let max = -1;
    let idx = -1;
    for (let k = i + 1; k < j; k++) {
      const d = distanciaASegmento(puntos[k]!, puntos[i]!, puntos[j]!);
      if (d > max) {
        max = d;
        idx = k;
      }
    }
    if (max > tolerancia && idx > 0) {
      conservar[idx] = true;
      pila.push([i, idx], [idx, j]);
    }
  }
  return puntos.filter((_, k) => conservar[k]);
}
