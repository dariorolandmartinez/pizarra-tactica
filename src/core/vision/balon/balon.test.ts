import { describe, expect, it } from "vitest";
import {
  candidatosBalon,
  cespedPorBloques,
  nucleoGauss,
  reducirMitad,
  type ImagenRGBA,
} from "./candidatos";
import { detectarBalon, pesosBalon, puntuarCandidatos } from "./detectar";
import { LADO_PARCHE, logitBalon, parche, sigmoide } from "./red";

/**
 * Los valores esperados salen de la versión de entrenamiento (Python + OpenCV + JAX) con las
 * mismas entradas inventadas: así se comprueba que la app calcula lo mismo sin guardar ninguna
 * imagen de partidos en el repositorio.
 */

/** Generador congruencial (el mismo que en Python). */
function azar(semilla: number, n: number): Float32Array {
  const out = new Float32Array(n);
  let s = semilla;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    out[i] = s / 2147483648;
  }
  return out;
}

/** Césped con franjas y textura, dos líneas, «cielo» arriba y discos blancos (balones). */
function sintetica(ancho = 1280, alto = 720): ImagenRGBA {
  const datos = new Uint8ClampedArray(ancho * alto * 4);
  const poner = (x: number, y: number, r: number, g: number, b: number) => {
    const j = (y * ancho + x) * 4;
    datos[j] = r;
    datos[j + 1] = g;
    datos[j + 2] = b;
    datos[j + 3] = 255;
  };
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      poner(
        x,
        y,
        40 + ((x * 3 + y * 5) % 9),
        110 + 18 * (Math.floor(x / 64) % 2) + ((x * 7 + y * 13) % 11),
        30 + ((x * 5 + y * 3) % 7),
      );
    }
  }
  for (let y = 150; y < 153; y++) for (let x = 0; x < ancho; x++) poner(x, y, 235, 235, 235);
  for (let y = 0; y < alto; y++) for (let x = 900; x < 903; x++) poner(x, y, 230, 230, 230);
  for (let y = 0; y < 100; y++) for (let x = 0; x < ancho; x++) poner(x, y, 120, 170, 200);
  const discos = [
    [300, 400, 4, 240],
    [640, 500, 7, 250],
    [1000, 300, 13, 245],
    [150, 650, 3, 220],
    [700, 60, 6, 250],
  ] as const;
  for (const [cx, cy, rad, col] of discos) {
    for (let y = cy - rad; y <= cy + rad; y++) {
      for (let x = cx - rad; x <= cx + rad; x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) poner(x, y, col, col, col);
      }
    }
  }
  return { ancho, alto, datos };
}

describe("detector del balón", () => {
  it("usa el mismo núcleo gaussiano que OpenCV", () => {
    expect(nucleoGauss(1.6).length).toBe(15);
    expect(nucleoGauss(4.0).length).toBe(33);
    const k = nucleoGauss(1.6);
    expect(k.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    expect(k[7]).toBeGreaterThan(k[6]!);
  });

  it("reduce a la mitad con la media de cada 2 × 2", () => {
    const m = Float32Array.from([0, 4, 8, 12, 1, 3, 9, 11]);
    const r = reducirMitad(m, 4, 2);
    expect(r.ancho).toBe(2);
    expect([...r.datos]).toEqual([2, 10]);
  });

  it("solo busca en el césped", () => {
    const zona = cespedPorBloques(sintetica());
    expect(zona.ancho).toBe(160);
    expect(zona.datos[0]).toBe(0); // cielo
    expect(zona.datos[60 * 160 + 80]).toBe(1); // césped
  });

  it("encuentra los balones del césped igual que la versión de entrenamiento", () => {
    const c = candidatosBalon(sintetica());
    const esperados = [
      [640, 500, 2, 126.165],
      [300, 400, 1, 117.243],
      [150, 650, 1, 108.639],
      [901, 151, 1, 75.717],
      [994, 294, 2, 74.632],
    ];
    for (const [i, [x, y, e, f]] of esperados.entries()) {
      expect(c[i]).toMatchObject({ x, y, escala: e });
      expect(c[i]!.fuerza).toBeCloseTo(f!, 2);
    }
    expect(c.length).toBe(150);
    // El del «cielo» (fuera del césped) no es candidato.
    expect(c.some((d) => Math.abs(d.x - 700) < 10 && Math.abs(d.y - 60) < 10)).toBe(false);
  });

  it("recorta el trozo de 24 × 24 a su escala, en azul-verde-rojo", () => {
    const img = sintetica();
    const c = candidatosBalon(img);
    const esperados = [
      {
        suma: 534.3588,
        p0: [0.12647059, 0.52156866, 0.17352942],
        ultimo: [0.12843138, 0.44607842, 0.16960785],
      },
      {
        suma: 535.1255,
        p0: [0.11764706, 0.46666667, 0.17647059],
        ultimo: [0.1254902, 0.45882353, 0.15686275],
      },
      {
        suma: 486.9451,
        p0: [0.11764706, 0.46666667, 0.17254902],
        ultimo: [0.1254902, 0.45882353, 0.1882353],
      },
    ];
    for (const [i, e] of esperados.entries()) {
      const p = parche(img, c[i]!);
      expect(p.length).toBe(LADO_PARCHE * LADO_PARCHE * 3);
      expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(e.suma, 2);
      for (let k = 0; k < 3; k++) {
        expect(p[k]).toBeCloseTo(e.p0[k]!, 5);
        expect(p[p.length - 3 + k]).toBeCloseTo(e.ultimo[k]!, 5);
      }
    }
  });

  it("la red da lo mismo que en el entrenamiento", () => {
    const pesos = pesosBalon();
    expect(pesos.c1.length).toBe(3 * 3 * 3 * 12);
    expect(pesos.d1.length).toBe(216 * 32);
    const esperados = [-8.79271, -10.80772, -10.09478, -9.21065, -9.52394];
    for (const [i, z] of esperados.entries()) {
      expect(logitBalon(pesos, azar(i + 1, 24 * 24 * 3))).toBeCloseTo(z, 3);
    }
    const img = sintetica();
    const c = candidatosBalon(img).slice(0, 5);
    const prob = c.map((d) => sigmoide(logitBalon(pesos, parche(img, d))));
    const esperadas = [0.999977, 0.999827, 0.999893, 1e-6, 0.007788];
    for (const [i, p] of esperadas.entries()) expect(prob[i]).toBeCloseTo(p, 4);
  });

  it("detectarBalon devuelve el más seguro solo si pasa el umbral", () => {
    const img = sintetica();
    const b = detectarBalon(img);
    expect(b).not.toBeNull();
    expect(b!.puntuacion).toBeGreaterThan(0.99);
    expect(detectarBalon(img, 0.99999)).toBeNull();
    const todos = puntuarCandidatos(img);
    expect(todos[0]!.puntuacion).toBeCloseTo(b!.puntuacion, 6);
  });
});
