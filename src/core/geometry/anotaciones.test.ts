import { describe, expect, it } from "vitest";
import {
  aNormalizado,
  aPixeles,
  crearAnotacion,
  encajar,
  esValida,
  formatoTiempo,
  tocaAnotacion,
  type Anotacion,
} from "./anotaciones";

describe("encajar un vídeo en la pantalla", () => {
  it("un vídeo 16:9 en una pantalla vertical queda con bandas arriba y abajo", () => {
    const r = encajar(400, 800, 1920, 1080);
    expect(r.ancho).toBe(400);
    expect(r.alto).toBeCloseTo(225);
    expect(r.y).toBeCloseTo((800 - 225) / 2);
  });

  it("normalizar y volver a píxeles es la identidad", () => {
    const r = encajar(1280, 700, 1920, 1080);
    const p = { x: 300, y: 250 };
    const v = aPixeles(r, aNormalizado(r, p));
    expect(v.x).toBeCloseTo(300);
    expect(v.y).toBeCloseTo(250);
  });
});

describe("anotaciones", () => {
  const r = { x: 0, y: 0, ancho: 1000, alto: 500 };

  it("un toque sin mover no es un dibujo válido", () => {
    expect(esValida(crearAnotacion("flecha", { x: 0.5, y: 0.5 }, "#fff"), r)).toBe(false);
    expect(esValida(crearAnotacion("lapiz", { x: 0.5, y: 0.5 }, "#fff"), r)).toBe(false);
  });

  it("la goma toca una flecha cerca de la línea y no lejos", () => {
    const f: Anotacion = {
      id: "f",
      tipo: "flecha",
      desde: { x: 0.1, y: 0.5 },
      hasta: { x: 0.9, y: 0.5 },
      color: "#fff",
    };
    expect(tocaAnotacion(f, r, { x: 500, y: 255 }, 12)).toBe(true);
    expect(tocaAnotacion(f, r, { x: 500, y: 300 }, 12)).toBe(false);
  });

  it("la goma toca un círculo por dentro y no por fuera", () => {
    const c: Anotacion = {
      id: "c",
      tipo: "circulo",
      desde: { x: 0.4, y: 0.4 },
      hasta: { x: 0.6, y: 0.6 },
      color: "#fff",
    };
    expect(tocaAnotacion(c, r, { x: 500, y: 250 }, 10)).toBe(true);
    expect(tocaAnotacion(c, r, { x: 700, y: 250 }, 10)).toBe(false);
  });

  it("la goma toca un trazo de lápiz", () => {
    const l: Anotacion = {
      id: "l",
      tipo: "lapiz",
      puntos: [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.5 },
      ],
      color: "#fff",
    };
    expect(tocaAnotacion(l, r, { x: 250, y: 125 }, 8)).toBe(true);
  });
});

describe("formatoTiempo", () => {
  it("minutos y segundos", () => {
    expect(formatoTiempo(0)).toBe("0:00");
    expect(formatoTiempo(65.7)).toBe("1:05");
    expect(formatoTiempo(NaN)).toBe("0:00");
  });
});
