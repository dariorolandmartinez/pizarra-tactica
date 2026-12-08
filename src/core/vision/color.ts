/** Colores de camiseta: utilidades puras para separar equipos (visión del vídeo). */
export type RGB = readonly [number, number, number];

export function hexARgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbAHex(c: RGB): string {
  return `#${c
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export function rgbAHsv([r, g, b]: RGB): [number, number, number] {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === R) h = ((G - B) / d) % 6;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

/** Píxel de césped (verde y algo saturado): no cuenta para el color de la camiseta. */
export function esCesped(c: RGB): boolean {
  const [h, s, v] = rgbAHsv(c);
  return h >= 65 && h <= 170 && s >= 0.2 && v >= 0.12;
}

/** Distancia de color aproximada a la percepción («redmean»). */
export function distanciaColor(a: RGB, b: RGB): number {
  const rm = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

/** Media de los píxeles que no son césped (null si casi todo es césped). */
export function colorMedio(pixeles: readonly RGB[]): RGB | null {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (const p of pixeles) {
    if (esCesped(p)) continue;
    r += p[0];
    g += p[1];
    b += p[2];
    n++;
  }
  if (n < Math.max(3, pixeles.length * 0.15)) return null;
  return [r / n, g / n, b / n];
}

/** k-medias determinista (inicio por puntos más alejados). */
export function kMedias(
  colores: readonly RGB[],
  k: number,
  iteraciones = 15,
): { centros: RGB[]; asignacion: number[]; tamanos: number[] } {
  if (colores.length === 0) return { centros: [], asignacion: [], tamanos: [] };
  const kk = Math.min(k, colores.length);
  const centros: RGB[] = [colores[0]!];
  while (centros.length < kk) {
    let mejor = colores[0]!;
    let dMax = -1;
    for (const c of colores) {
      const d = Math.min(...centros.map((x) => distanciaColor(c, x)));
      if (d > dMax) {
        dMax = d;
        mejor = c;
      }
    }
    centros.push(mejor);
  }
  let asignacion = new Array<number>(colores.length).fill(0);
  for (let it = 0; it < iteraciones; it++) {
    asignacion = colores.map((c) => {
      let j = 0;
      let dMin = Infinity;
      centros.forEach((x, i) => {
        const d = distanciaColor(c, x);
        if (d < dMin) {
          dMin = d;
          j = i;
        }
      });
      return j;
    });
    for (let i = 0; i < centros.length; i++) {
      const miembros = colores.filter((_, n) => asignacion[n] === i);
      if (!miembros.length) continue;
      const s = miembros.reduce<[number, number, number]>(
        (acc, c) => [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]],
        [0, 0, 0],
      );
      centros[i] = [s[0] / miembros.length, s[1] / miembros.length, s[2] / miembros.length];
    }
  }
  const tamanos = centros.map((_, i) => asignacion.filter((a) => a === i).length);
  return { centros, asignacion, tamanos };
}
