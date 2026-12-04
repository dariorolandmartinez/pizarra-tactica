import { describe, expect, it } from "vitest";
import type { AnimacionAB } from "../model/prototipo";
import { estadoEn, numeroDeFotogramas, tiempoDeFotograma, tiempoIdaYVuelta } from "./estadoEn";

const anim: AnimacionAB = {
  a: { j1: { x: 0, y: 0 }, j2: { x: 10, y: 20 }, soloA: { x: 1, y: 1 } },
  b: { j1: { x: 30, y: 60 }, j2: { x: 10, y: 20 }, soloB: { x: 2, y: 2 } },
  duracion: 3,
};

describe("estadoEn", () => {
  it("en t = 0 devuelve la posición A", () => {
    expect(estadoEn(anim, 0).j1).toEqual({ x: 0, y: 0 });
  });

  it("en t = duración devuelve la posición B", () => {
    expect(estadoEn(anim, 3).j1).toEqual({ x: 30, y: 60 });
  });

  it("interpola linealmente", () => {
    expect(estadoEn(anim, 1.5).j1).toEqual({ x: 15, y: 30 });
    const p = estadoEn(anim, 1).j1!;
    expect(p.x).toBeCloseTo(10);
    expect(p.y).toBeCloseTo(20);
  });

  it("limita t fuera del intervalo", () => {
    expect(estadoEn(anim, -5).j1).toEqual({ x: 0, y: 0 });
    expect(estadoEn(anim, 99).j1).toEqual({ x: 30, y: 60 });
  });

  it("una ficha que no se mueve se queda quieta", () => {
    expect(estadoEn(anim, 2.2).j2).toEqual({ x: 10, y: 20 });
  });

  it("una ficha que solo está en A o en B no desaparece", () => {
    const e = estadoEn(anim, 1.5);
    expect(e.soloA).toEqual({ x: 1, y: 1 });
    expect(e.soloB).toEqual({ x: 2, y: 2 });
  });

  it("con duración 0 devuelve directamente B", () => {
    expect(estadoEn({ ...anim, duracion: 0 }, 0).j1).toEqual({ x: 30, y: 60 });
  });

  it("es determinista y no modifica la entrada", () => {
    const copia = structuredClone(anim);
    const e1 = estadoEn(anim, 0.7);
    const e2 = estadoEn(anim, 0.7);
    expect(e1).toEqual(e2);
    expect(anim).toEqual(copia);
  });
});

describe("tiempoIdaYVuelta", () => {
  it("va de 0 a la duración y vuelve", () => {
    expect(tiempoIdaYVuelta(0, 3)).toBe(0);
    expect(tiempoIdaYVuelta(1, 3)).toBe(1);
    expect(tiempoIdaYVuelta(3, 3)).toBe(3);
    expect(tiempoIdaYVuelta(4, 3)).toBe(2);
    expect(tiempoIdaYVuelta(6, 3)).toBe(0);
    expect(tiempoIdaYVuelta(7.5, 3)).toBeCloseTo(1.5);
    expect(tiempoIdaYVuelta(10, 3)).toBeCloseTo(2);
  });

  it("devuelve 0 si la duración no es positiva", () => {
    expect(tiempoIdaYVuelta(5, 0)).toBe(0);
  });
});

describe("fotogramas a paso fijo", () => {
  it("10 s a 30 fps son 300 fotogramas", () => {
    expect(numeroDeFotogramas(10, 30)).toBe(300);
  });

  it("el último fotograma cae justo antes del final", () => {
    expect(tiempoDeFotograma(299, 30)).toBeCloseTo(9.9667, 3);
  });
});
