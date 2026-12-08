import type { Vec2 } from "./vec";

/**
 * Holgura táctil (en metros) de cada objeto: el radio mínimo deseado, pero nunca más de la mitad
 * de la distancia a su vecino más cercano. Así las zonas ampliadas de dos fichas juntas no se
 * pisan y cada toque va a la ficha más cercana.
 */
export function holgurasTactiles(
  centros: ReadonlyArray<{ readonly id: string } & Vec2>,
  minimo: number,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const a of centros) {
    let d = Infinity;
    for (const b of centros) {
      if (a === b) continue;
      d = Math.min(d, Math.hypot(b.x - a.x, b.y - a.y));
    }
    out.set(a.id, Math.min(minimo, d / 2));
  }
  return out;
}
