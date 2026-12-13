/**
 * Una parte grabada en varios vídeos seguidos (la cámara corta la grabación en varios archivos).
 * El tiempo de las jugadas es siempre el de la parte entera; aquí se pasa al vídeo que toca.
 */

/** Segundo de la parte en que empieza cada vídeo. */
export function iniciosDeTrozos(duraciones: readonly number[]): number[] {
  const inicios: number[] = [];
  let t = 0;
  for (const d of duraciones) {
    inicios.push(t);
    t += Math.max(0, d);
  }
  return inicios;
}

export function duracionTotal(duraciones: readonly number[]): number {
  return duraciones.reduce((s, d) => s + Math.max(0, d), 0);
}

/** Vídeo que contiene el segundo `t` de la parte y su tiempo dentro de él. */
export function trozoEn(
  duraciones: readonly number[],
  t: number,
): { indice: number; local: number } {
  if (duraciones.length === 0) return { indice: 0, local: Math.max(0, t) };
  const inicios = iniciosDeTrozos(duraciones);
  let indice = 0;
  for (let i = 0; i < inicios.length; i++) if (t >= inicios[i]!) indice = i;
  const d = Math.max(0, duraciones[indice]!);
  return { indice, local: Math.min(Math.max(0, t - inicios[indice]!), d) };
}

/**
 * Un tramo de la parte (p. ej. el clip de una jugada) dentro de un solo vídeo: el que contiene
 * `centro`; si el tramo pasa al vídeo de al lado, se corta en el borde.
 */
export function tramoEnTrozo(
  duraciones: readonly number[],
  inicio: number,
  fin: number,
  centro: number,
): { indice: number; inicio: number; fin: number } {
  const { indice } = trozoEn(duraciones, centro);
  const desde = iniciosDeTrozos(duraciones)[indice] ?? 0;
  const d = Math.max(0, duraciones[indice] ?? Infinity);
  return {
    indice,
    inicio: Math.min(Math.max(0, inicio - desde), d),
    fin: Math.min(Math.max(0, fin - desde), d),
  };
}
