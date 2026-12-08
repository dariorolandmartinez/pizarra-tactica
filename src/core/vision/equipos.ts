import { distanciaColor, hexARgb, kMedias, type RGB } from "./color";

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

/**
 * Agrupa los colores de camiseta vistos y decide qué grupo es cada equipo: los dos grupos más
 * grandes son los equipos (se emparejan con los colores elegidos de la forma que mejor encaje);
 * un grupo parecido al color de nuestro portero es el portero; el resto, «otro» (árbitro…).
 */
export function aprenderEquipos(colores: readonly RGB[], ref: Colores): ModeloEquipos {
  const { centros, tamanos } = kMedias(colores, 4);
  if (centros.length < 2) return { centros, equipos: centros.map(() => "otro") };
  const orden = centros.map((_, i) => i).sort((a, b) => tamanos[b]! - tamanos[a]!);
  const [a, b] = [orden[0]!, orden[1]!];
  const n = hexARgb(ref.nosotros);
  const r = hexARgb(ref.rival);
  const p = hexARgb(ref.portero);
  const directo = distanciaColor(centros[a]!, n) + distanciaColor(centros[b]!, r);
  const cruzado = distanciaColor(centros[a]!, r) + distanciaColor(centros[b]!, n);
  const equipos: EquipoVisto[] = centros.map(() => "otro");
  equipos[a] = directo <= cruzado ? "nosotros" : "rival";
  equipos[b] = directo <= cruzado ? "rival" : "nosotros";
  // Portero: el grupo restante más parecido al color elegido, si se parece de verdad.
  let mejor = -1;
  let dMin = Infinity;
  centros.forEach((c, i) => {
    if (i === a || i === b) return;
    const d = distanciaColor(c, p);
    if (d < dMin) {
      dMin = d;
      mejor = i;
    }
  });
  if (mejor >= 0 && dMin < 220) equipos[mejor] = "portero";
  return { centros, equipos };
}

export function clasificarColor(c: RGB, m: ModeloEquipos): EquipoVisto {
  let j = -1;
  let dMin = Infinity;
  m.centros.forEach((x, i) => {
    const d = distanciaColor(c, x);
    if (d < dMin) {
      dMin = d;
      j = i;
    }
  });
  return j < 0 || dMin > 260 ? "otro" : m.equipos[j]!;
}
