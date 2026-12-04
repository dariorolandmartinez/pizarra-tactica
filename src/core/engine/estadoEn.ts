import { clamp, lerpVec, type Vec2 } from "../geometry/vec";
import type { AnimacionAB, Posiciones } from "../model/prototipo";

/**
 * Estado de la escena en el instante `t` (segundos) de una animación A→B.
 * Función pura: la usan la reproducción en pantalla y la exportación a vídeo,
 * así que lo que se ve es exactamente lo que se exporta.
 *
 * - `t` fuera de [0, duracion] se limita a los extremos.
 * - Una ficha que solo existe en A o en B se queda quieta donde esté.
 */
export function estadoEn(anim: AnimacionAB, t: number): Posiciones {
  const u = anim.duracion > 0 ? clamp(t / anim.duracion, 0, 1) : 1;
  const out: Record<string, Vec2> = {};
  for (const id of Object.keys(anim.a)) {
    const pa = anim.a[id];
    const pb = anim.b[id];
    if (pa) out[id] = pb ? lerpVec(pa, pb, u) : pa;
  }
  for (const id of Object.keys(anim.b)) {
    const pb = anim.b[id];
    if (pb && !(id in out)) out[id] = pb;
  }
  return out;
}

/**
 * Convierte un tiempo global en tiempo local de la animación cuando se repite en ida y vuelta
 * (A→B→A→B…), para que el vídeo de prueba sea continuo y sin saltos.
 */
export function tiempoIdaYVuelta(t: number, duracion: number): number {
  if (duracion <= 0) return 0;
  const periodo = 2 * duracion;
  const m = ((t % periodo) + periodo) % periodo;
  return m <= duracion ? m : periodo - m;
}

/** Número de fotogramas de un vídeo de `duracionS` segundos a `fps`. */
export function numeroDeFotogramas(duracionS: number, fps: number): number {
  return Math.max(0, Math.round(duracionS * fps));
}

/** Marca de tiempo (segundos) del fotograma `i` a paso fijo. */
export function tiempoDeFotograma(i: number, fps: number): number {
  return i / fps;
}
