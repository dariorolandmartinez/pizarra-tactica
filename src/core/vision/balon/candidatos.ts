/**
 * Candidatos a balón: puntos claros y redondos sobre el césped.
 *
 * Es la misma receta con la que se entrenó la red (`ia/candidatos.py` fuera del repositorio) y
 * hay que mantenerlas iguales:
 * - m = canal mínimo de cada píxel (el blanco es alto en los tres canales; el césped, no).
 * - Escala 1 (balón de ~4–12 px): diferencia de gaussianas σ 1,6 − σ 4,0 a resolución entera.
 * - Escala 2 (~12–30 px): la misma diferencia sobre m reducida a la mitad (media de 2 × 2).
 * - Máximos locales en 9 × 9 con respuesta > 22, dentro del césped.
 * - Césped: bloques de 8 × 8 con ≥ 50 % de píxeles verdes, cerrados con 5 × 5.
 * - Si dos candidatos casi coinciden se queda el más fuerte; como mucho 150.
 *
 * La imagen debe venir con 1280 px de ancho (se entrenó así); el alto, el que salga.
 */

/** Imagen RGBA (como `ImageData`). */
export interface ImagenRGBA {
  readonly ancho: number;
  readonly alto: number;
  readonly datos: Uint8ClampedArray | Uint8Array;
}

export interface CandidatoBalon {
  /** Centro en píxeles de la imagen. */
  readonly x: number;
  readonly y: number;
  /** Respuesta del filtro (cuánto destaca el punto claro). */
  readonly fuerza: number;
  /** 1 = balón pequeño (lejos), 2 = grande (cerca). */
  readonly escala: 1 | 2;
}

export const ANCHO_BALON = 1280;
export const UMBRAL_CANDIDATO = 22;
export const MAX_CANDIDATOS = 150;

/** Canal mínimo de cada píxel. */
export function canalMinimo(img: ImagenRGBA): Float32Array {
  const n = img.ancho * img.alto;
  const m = new Float32Array(n);
  const d = img.datos;
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const r = d[j]!;
    const g = d[j + 1]!;
    const b = d[j + 2]!;
    m[i] = r < g ? (r < b ? r : b) : g < b ? g : b;
  }
  return m;
}

/** Núcleo gaussiano como el de OpenCV (`getGaussianKernel`) para imágenes de coma flotante. */
export function nucleoGauss(sigma: number): Float32Array {
  const n = Math.round(sigma * 8 + 1) | 1;
  const k = new Float64Array(n);
  let suma = 0;
  for (let i = 0; i < n; i++) {
    const x = i - (n - 1) / 2;
    k[i] = Math.exp((-0.5 / (sigma * sigma)) * x * x);
    suma += k[i]!;
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = k[i]! / suma;
  return out;
}

/** Índice en espejo sin repetir el borde (como BORDER_REFLECT_101: …cb|abc…). */
function espejo101(i: number, n: number): number {
  if (n === 1) return 0;
  while (i < 0 || i >= n) i = i < 0 ? -i : 2 * n - 2 - i;
  return i;
}

/**
 * Desenfoque gaussiano separable (filas y después columnas), bordes en espejo. Las columnas se
 * recorren fila a fila (en el orden de la memoria) y se aprovecha que el núcleo es simétrico.
 */
export function desenfocar(m: Float32Array, ancho: number, alto: number, sigma: number) {
  const k = nucleoGauss(sigma);
  const r = (k.length - 1) / 2;
  const kc = k[r]!;
  const tmp = new Float32Array(m.length);
  const fila = new Float32Array(ancho + 2 * r);
  for (let y = 0; y < alto; y++) {
    const o = y * ancho;
    for (let x = -r; x < ancho + r; x++) fila[x + r] = m[o + espejo101(x, ancho)]!;
    for (let x = 0; x < ancho; x++) {
      const c = x + r;
      let s = kc * fila[c]!;
      for (let i = 1; i <= r; i++) s += k[r + i]! * (fila[c - i]! + fila[c + i]!);
      tmp[o + x] = s;
    }
  }
  const out = new Float32Array(m.length);
  const acc = new Float64Array(ancho);
  for (let y = 0; y < alto; y++) {
    const c0 = y * ancho;
    for (let x = 0; x < ancho; x++) acc[x] = kc * tmp[c0 + x]!;
    for (let i = 1; i <= r; i++) {
      const a = espejo101(y - i, alto) * ancho;
      const b = espejo101(y + i, alto) * ancho;
      const ki = k[r + i]!;
      for (let x = 0; x < ancho; x++) acc[x]! += ki * (tmp[a + x]! + tmp[b + x]!);
    }
    for (let x = 0; x < ancho; x++) out[c0 + x] = acc[x]!;
  }
  return out;
}

/** Diferencia de gaussianas σ 1,6 − σ 4,0. */
export function diferenciaGauss(m: Float32Array, ancho: number, alto: number): Float32Array {
  const a = desenfocar(m, ancho, alto, 1.6);
  const b = desenfocar(m, ancho, alto, 4.0);
  for (let i = 0; i < a.length; i++) a[i] = a[i]! - b[i]!;
  return a;
}

/** Reduce a la mitad con la media de cada bloque de 2 × 2. */
export function reducirMitad(m: Float32Array, ancho: number, alto: number) {
  const w = Math.floor(ancho / 2);
  const h = Math.floor(alto / 2);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = 2 * y * ancho + 2 * x;
      out[y * w + x] = (m[i]! + m[i + 1]! + m[i + ancho]! + m[i + ancho + 1]!) / 4;
    }
  }
  return { datos: out, ancho: w, alto: h };
}

/** Máximo (o mínimo) de cada ventana cuadrada de lado `n`, recortada a la imagen. */
function filtroExtremo(
  d: ArrayLike<number>,
  ancho: number,
  alto: number,
  n: number,
  maximo: boolean,
): Float32Array {
  const r = (n - 1) / 2;
  const peor = maximo ? -Infinity : Infinity;
  const tmp = new Float32Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    const o = y * ancho;
    for (let x = 0; x < ancho; x++) {
      let v = peor;
      const x1 = Math.min(ancho - 1, x + r);
      for (let i = Math.max(0, x - r); i <= x1; i++) {
        const w = d[o + i]!;
        if (maximo ? w > v : w < v) v = w;
      }
      tmp[o + x] = v;
    }
  }
  const out = new Float32Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    const o = y * ancho;
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(alto - 1, y + r);
    for (let x = 0; x < ancho; x++) out[o + x] = tmp[y0 * ancho + x]!;
    for (let yy = y0 + 1; yy <= y1; yy++) {
      const f = yy * ancho;
      if (maximo) {
        for (let x = 0; x < ancho; x++) if (tmp[f + x]! > out[o + x]!) out[o + x] = tmp[f + x]!;
      } else {
        for (let x = 0; x < ancho; x++) if (tmp[f + x]! < out[o + x]!) out[o + x] = tmp[f + x]!;
      }
    }
  }
  return out;
}

/** Bloques de 8 × 8 px que son césped (cerrado con 5 × 5 para incluir a los jugadores). */
export function cespedPorBloques(img: ImagenRGBA): {
  datos: Uint8Array;
  ancho: number;
  alto: number;
} {
  const w = Math.floor(img.ancho / 8);
  const h = Math.floor(img.alto / 8);
  const cuenta = new Float32Array(w * h);
  const d = img.datos;
  for (let y = 0; y < h * 8; y++) {
    for (let x = 0; x < w * 8; x++) {
      const j = (y * img.ancho + x) * 4;
      const r = d[j]!;
      const g = d[j + 1]!;
      const b = d[j + 2]!;
      if (g > r + 8 && g > b + 4 && g > 50) cuenta[(y >> 3) * w + (x >> 3)]! += 1;
    }
  }
  const bloques = new Float32Array(w * h);
  for (let i = 0; i < bloques.length; i++) bloques[i] = cuenta[i]! >= 32 ? 1 : 0;
  const cerrado = filtroExtremo(filtroExtremo(bloques, w, h, 5, true), w, h, 5, false);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = cerrado[i]! > 0 ? 1 : 0;
  return { datos: out, ancho: w, alto: h };
}

export function candidatosBalon(
  img: ImagenRGBA,
  umbral = UMBRAL_CANDIDATO,
  maximo = MAX_CANDIDATOS,
): CandidatoBalon[] {
  const zona = cespedPorBloques(img);
  const m = canalMinimo(img);
  const mitad = reducirMitad(m, img.ancho, img.alto);
  const todos: CandidatoBalon[] = [];
  const escalas = [
    { escala: 1 as const, datos: m, ancho: img.ancho, alto: img.alto },
    { escala: 2 as const, ...mitad },
  ];
  for (const { escala, datos, ancho, alto } of escalas) {
    const d = diferenciaGauss(datos, ancho, alto);
    const max = filtroExtremo(d, ancho, alto, 9, true);
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const i = y * ancho + x;
        const v = d[i]!;
        if (v <= umbral || v < max[i]!) continue;
        const X = x * escala;
        const Y = y * escala;
        const bx = Math.min(X >> 3, zona.ancho - 1);
        const by = Math.min(Y >> 3, zona.alto - 1);
        if (!zona.datos[by * zona.ancho + bx]) continue;
        todos.push({ x: X, y: Y, fuerza: v, escala });
      }
    }
  }
  todos.sort((a, b) => b.fuerza - a.fuerza);
  const elegidos: CandidatoBalon[] = [];
  for (const c of todos) {
    const lejos = elegidos.every(
      (e) => Math.abs(c.x - e.x) + Math.abs(c.y - e.y) > 6 * Math.max(c.escala, e.escala),
    );
    if (!lejos) continue;
    elegidos.push(c);
    if (elegidos.length >= maximo) break;
  }
  return elegidos;
}
