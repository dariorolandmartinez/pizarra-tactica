import type { RGB } from "./color";
import type { EquipoVisto } from "./equipos";

const distanciaColor = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
import type { FotogramaVisto } from "./interpretar";

/**
 * Seguir a cada jugador de un fotograma al siguiente (idea tomada de pitch-replay, MIT: el equipo
 * se decide por jugador seguido, no imagen a imagen). Así un jugador lejano o en sombra, cuyo
 * color no se ve bien en un fotograma, hereda el equipo que se le vio en los demás. También sirve
 * para saber qué imágenes no son nuestro partido (la cámara se fue a otro campo o al cielo).
 */

/** Pista (jugador seguido) de cada persona de cada fotograma. */
export function seguirPersonas(
  fotogramas: readonly FotogramaVisto[],
  opciones: { maxHueco?: number; maxDistancia?: number } = {},
): number[][] {
  const maxHueco = opciones.maxHueco ?? 1.2; // s sin verlo antes de darlo por perdido
  const maxDistancia = opciones.maxDistancia ?? 1.5; // en alturas de la persona
  const vivas: {
    id: number;
    x: number;
    y: number;
    alto: number;
    t: number;
    giro: number;
    color: RGB | null;
  }[] = [];
  let siguiente = 0;
  return fotogramas.map((f) => {
    const giro = f.giro ?? 0;
    for (let i = vivas.length - 1; i >= 0; i--)
      if (f.t - vivas[i]!.t > maxHueco) vivas.splice(i, 1);
    // Todas las parejas posibles, de la más cercana a la más lejana.
    const parejas: { p: number; v: number; d: number }[] = [];
    f.personas.forEach((p, pi) => {
      vivas.forEach((v, vi) => {
        // Si la cámara giró a la derecha, lo que se ve se desplaza a la izquierda.
        const x = v.x - (giro - v.giro);
        const escala = Math.max(p.alto, v.alto, 0.01);
        const razon = p.alto / Math.max(v.alto, 1e-6);
        if (razon < 0.6 || razon > 1.6) return;
        // Camisetas claramente distintas: son dos jugadores que se cruzan, no el mismo.
        if (p.color && v.color && distanciaColor(p.color, v.color) > 70) return;
        const d = Math.hypot(p.x - x, p.y - v.y) / escala;
        if (d <= maxDistancia) parejas.push({ p: pi, v: vi, d });
      });
    });
    parejas.sort((a, b) => a.d - b.d);
    const asignada = new Array<number>(f.personas.length).fill(-1);
    const usada = new Set<number>();
    for (const { p, v } of parejas) {
      if (asignada[p] !== -1 || usada.has(v)) continue;
      asignada[p] = vivas[v]!.id;
      usada.add(v);
    }
    return f.personas.map((p, i) => {
      let id = asignada[i]!;
      if (id === -1) {
        id = siguiente++;
        vivas.push({ id, x: p.x, y: p.y, alto: p.alto, t: f.t, giro, color: p.color });
      } else {
        const v = vivas.find((x) => x.id === id)!;
        Object.assign(v, { x: p.x, y: p.y, alto: p.alto, t: f.t, giro, color: p.color ?? v.color });
      }
      return id;
    });
  });
}

/**
 * Equipo de cada persona por votación de su pista: con al menos 2 votos y más de la mitad para
 * un equipo, toda la pista es de ese equipo (también los fotogramas en que no se vio su color).
 * `equipos[f][p]` es lo que salió imagen a imagen, o null si no se vio el color.
 */
export function equiposPorSeguimiento(
  pistas: readonly (readonly number[])[],
  equipos: readonly (readonly (EquipoVisto | null)[])[],
): EquipoVisto[][] {
  const votos = new Map<number, Map<EquipoVisto, number>>();
  pistas.forEach((fila, f) =>
    fila.forEach((id, p) => {
      const e = equipos[f]?.[p];
      if (!e) return;
      const m = votos.get(id) ?? new Map<EquipoVisto, number>();
      m.set(e, (m.get(e) ?? 0) + 1);
      votos.set(id, m);
    }),
  );
  const ganador = new Map<number, EquipoVisto>();
  for (const [id, m] of votos) {
    const total = [...m.values()].reduce((s, n) => s + n, 0);
    const [mejor, n] = [...m.entries()].sort((a, b) => b[1] - a[1])[0]!;
    if (total >= 2 && n / total > 0.5) ganador.set(id, mejor);
  }
  return pistas.map((fila, f) => fila.map((id, p) => ganador.get(id) ?? equipos[f]?.[p] ?? "otro"));
}

/**
 * Fotogramas que no son nuestro partido: casi no se ve césped, o se ven personas pero casi
 * ninguna de nuestros dos equipos (la cámara siguió el balón de otro partido). Se decide por
 * mayoría en ±2 s para no quitar imágenes sueltas.
 */
export function fotogramasAjenos(
  fotogramas: readonly FotogramaVisto[],
  equipos: readonly (readonly EquipoVisto[])[],
): boolean[] {
  const raro = fotogramas.map((f, i) => {
    // Solo con «verde» (análisis nuevos): el «cesped» antiguo confundía el césped al sol con flúor.
    if (f.verde !== undefined && f.verde < 0.2) return true;
    const es = equipos[i] ?? [];
    if (es.length < 3) return false; // pocas personas: no se puede saber
    const nuestros = es.filter((e) => e !== "otro").length;
    return nuestros / es.length < 0.35;
  });
  return fotogramas.map((f, i) => {
    let si = 0;
    let n = 0;
    for (let j = i; j >= 0 && f.t - fotogramas[j]!.t <= 2; j--) {
      n++;
      if (raro[j]) si++;
    }
    for (let j = i + 1; j < fotogramas.length && fotogramas[j]!.t - f.t <= 2; j++) {
      n++;
      if (raro[j]) si++;
    }
    return si / n > 0.5;
  });
}
