import type { CandidatoBalon, ImagenRGBA } from "./candidatos";

/**
 * La red pequeña que mira un trozo de 24 × 24 alrededor de cada candidato y dice si es el balón
 * (0–1). Entrenada fuera de la app (JAX en CPU) con imágenes públicas de fútbol (Roboflow
 * «Football Player Detection», CC BY 4.0) y con trozos del partido de Darío revisados a mano.
 * Tres capas convolucionales (12, 24 y 24 filtros de 3 × 3, ReLU y máximo de 2 × 2) y dos densas
 * (32 y 1). Unos 15 000 números (`pesos.ts`).
 */

export const LADO_PARCHE = 24;

/** Pesos de la red (formas como en JAX: convoluciones HWIO, densas entrada × salida). */
export interface PesosRed {
  readonly c1: Float32Array;
  readonly b1: Float32Array;
  readonly c2: Float32Array;
  readonly b2: Float32Array;
  readonly c3: Float32Array;
  readonly b3: Float32Array;
  readonly d1: Float32Array;
  readonly e1: Float32Array;
  readonly d2: Float32Array;
  readonly e2: Float32Array;
}

function espejo(i: number, n: number): number {
  // Como BORDER_REFLECT: …cba|abc…
  while (i < 0 || i >= n) i = i < 0 ? -i - 1 : 2 * n - i - 1;
  return i;
}

/**
 * Trozo de 24 × 24 alrededor del candidato a su escala (media de bloques de escala × escala),
 * en [0, 1] y con los canales en el orden con que se entrenó (azul, verde, rojo).
 */
export function parche(img: ImagenRGBA, c: CandidatoBalon, out?: Float32Array): Float32Array {
  const L = LADO_PARCHE;
  const p = out ?? new Float32Array(L * L * 3);
  const e = c.escala;
  const x0 = c.x - (L / 2) * e;
  const y0 = c.y - (L / 2) * e;
  const d = img.datos;
  const div = e * e * 255;
  for (let py = 0; py < L; py++) {
    for (let px = 0; px < L; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < e; dy++) {
        const fy = espejo(y0 + py * e + dy, img.alto) * img.ancho;
        for (let dx = 0; dx < e; dx++) {
          const j = (fy + espejo(x0 + px * e + dx, img.ancho)) * 4;
          r += d[j]!;
          g += d[j + 1]!;
          b += d[j + 2]!;
        }
      }
      const o = (py * L + px) * 3;
      p[o] = b / div;
      p[o + 1] = g / div;
      p[o + 2] = r / div;
    }
  }
  return p;
}

/** Una capa convolucional 3 × 3 «same» (ceros fuera) + ReLU + máximo de 2 × 2, con su memoria. */
interface Capa {
  readonly lado: number;
  readonly cin: number;
  readonly cout: number;
  /** Pesos ordenados [salida][fila][columna][entrada] para leerlos seguidos. */
  readonly w: Float32Array;
  readonly b: Float32Array;
  /** Entrada con un borde de ceros: (lado + 2)² × cin. */
  readonly entrada: Float32Array;
  readonly salida: Float32Array;
}

function capa(lado: number, w: Float32Array, b: Float32Array): Capa {
  const cout = b.length;
  const cin = w.length / (9 * cout);
  const t = new Float32Array(w.length);
  // HWIO → O, H, W, I
  for (let di = 0; di < 3; di++)
    for (let dj = 0; dj < 3; dj++)
      for (let ci = 0; ci < cin; ci++)
        for (let co = 0; co < cout; co++)
          t[((co * 3 + di) * 3 + dj) * cin + ci] = w[((di * 3 + dj) * cin + ci) * cout + co]!;
  return {
    lado,
    cin,
    cout,
    w: t,
    b,
    entrada: new Float32Array((lado + 2) * (lado + 2) * cin),
    salida: new Float32Array((lado / 2) * (lado / 2) * cout),
  };
}

/** Calcula la capa: lee `entrada` (ya rellena por dentro) y deja el resultado en `salida`. */
function calcular(c: Capa): void {
  const { lado, cin, cout, w, b, entrada, salida } = c;
  const P = lado + 2;
  const fila = 3 * cin;
  const m = lado / 2;
  salida.fill(0); // tras la ReLU todo es ≥ 0: el máximo empieza en 0
  for (let i = 0; i < lado; i++) {
    for (let j = 0; j < lado; j++) {
      const so = ((i >> 1) * m + (j >> 1)) * cout;
      for (let co = 0; co < cout; co++) {
        let s = b[co]!;
        let k = co * 9 * cin;
        for (let di = 0; di < 3; di++) {
          let xo = ((i + di) * P + j) * cin;
          const fin = xo + fila;
          for (; xo < fin; xo++, k++) s += entrada[xo]! * w[k]!;
        }
        if (s > salida[so + co]!) salida[so + co] = s;
      }
    }
  }
}

/** Copia una salida (m × m × c) dentro de la entrada con borde de la capa siguiente. */
function pasar(salida: Float32Array, sig: Capa): void {
  const { lado, cin, entrada } = sig;
  const P = lado + 2;
  for (let i = 0; i < lado; i++) {
    entrada.set(salida.subarray(i * lado * cin, (i + 1) * lado * cin), ((i + 1) * P + 1) * cin);
  }
}

interface Evaluador {
  readonly capas: readonly [Capa, Capa, Capa];
  readonly p: PesosRed;
}

const evaluadores = new WeakMap<PesosRed, Evaluador>();

function evaluador(p: PesosRed): Evaluador {
  let e = evaluadores.get(p);
  if (!e) {
    const L = LADO_PARCHE;
    e = { p, capas: [capa(L, p.c1, p.b1), capa(L / 2, p.c2, p.b2), capa(L / 4, p.c3, p.b3)] };
    evaluadores.set(p, e);
  }
  return e;
}

/** Salida de la red antes de la sigmoide (log-odds de que sea el balón). */
export function logitBalon(p: PesosRed, entrada: Float32Array): number {
  const { capas } = evaluador(p);
  const [a, b, c] = capas;
  const L = LADO_PARCHE;
  const P = L + 2;
  for (let i = 0; i < L; i++) {
    for (let j = 0; j < L; j++) {
      const o = (i * L + j) * 3;
      const d = ((i + 1) * P + j + 1) * 3;
      a.entrada[d] = entrada[o]! - 0.5;
      a.entrada[d + 1] = entrada[o + 1]! - 0.5;
      a.entrada[d + 2] = entrada[o + 2]! - 0.5;
    }
  }
  calcular(a);
  pasar(a.salida, b);
  calcular(b);
  pasar(b.salida, c);
  calcular(c);
  const x = c.salida;
  const oculta = p.e1.length;
  let z = p.e2[0]!;
  for (let h = 0; h < oculta; h++) {
    let s = p.e1[h]!;
    for (let i = 0; i < x.length; i++) s += x[i]! * p.d1[i * oculta + h]!;
    if (s > 0) z += s * p.d2[h]!;
  }
  return z;
}

export const sigmoide = (z: number) => 1 / (1 + Math.exp(-z));
