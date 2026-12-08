import { describe, expect, it } from "vitest";
import { crearCampo } from "../model/pizarra";
import {
  aMetros,
  aPantalla,
  camaraEditor,
  orientacionEfectiva,
  rectVisible,
  zoomEnPunto,
} from "./camaraEditor";

const f11 = crearCampo("f11");

describe("orientación automática", () => {
  const completo = rectVisible(f11, "completo");
  const medio = rectVisible(f11, "medio");

  it("campo completo: vertical en móvil, horizontal en tablet apaisada y portátil", () => {
    expect(orientacionEfectiva("auto", 390, 700, completo)).toBe("vertical");
    expect(orientacionEfectiva("auto", 1280, 640, completo)).toBe("horizontal");
    expect(orientacionEfectiva("horizontal", 390, 700, completo)).toBe("horizontal");
  });

  it("medio campo: portería arriba en pantallas apaisadas, horizontal en el móvil", () => {
    expect(orientacionEfectiva("auto", 1280, 640, medio)).toBe("vertical");
    expect(orientacionEfectiva("auto", 390, 700, medio)).toBe("horizontal");
  });
});

describe("rectVisible", () => {
  it("el medio campo incluye el círculo central entero y la portería", () => {
    const r = rectVisible(f11, "medio");
    expect(r.x0).toBeLessThan(52.5 - 9.15);
    expect(r.x0).toBeGreaterThan(40);
    expect(r.x1).toBeGreaterThan(105);
  });
});

describe("cámara del editor", () => {
  const rect = rectVisible(f11, "completo");

  it("horizontal: encaja y centra", () => {
    const c = camaraEditor(rect, "horizontal", 1280, 800);
    const a = aPantalla(c, { x: rect.x0, y: rect.y0 });
    const b = aPantalla(c, { x: rect.x1, y: rect.y1 });
    expect(Math.min(a.x, 1280 - b.x)).toBeCloseTo(Math.max(a.x, 1280 - b.x), 6);
    expect(a.x).toBeGreaterThanOrEqual(-1e-9);
    expect(b.y).toBeLessThanOrEqual(800 + 1e-9);
  });

  it("vertical: la portería de x = largo queda arriba y todo cabe", () => {
    const c = camaraEditor(rect, "vertical", 390, 700);
    expect(c.rotacion).toBe(-90);
    const arriba = aPantalla(c, { x: 105, y: 34 });
    const abajo = aPantalla(c, { x: 0, y: 34 });
    expect(arriba.y).toBeLessThan(abajo.y);
    for (const p of [
      { x: rect.x0, y: rect.y0 },
      { x: rect.x1, y: rect.y1 },
    ]) {
      const s = aPantalla(c, p);
      expect(s.x).toBeGreaterThanOrEqual(-1e-6);
      expect(s.x).toBeLessThanOrEqual(390 + 1e-6);
      expect(s.y).toBeGreaterThanOrEqual(-1e-6);
      expect(s.y).toBeLessThanOrEqual(700 + 1e-6);
    }
  });

  it("metros → pantalla → metros es la identidad en ambas orientaciones", () => {
    for (const o of ["horizontal", "vertical"] as const) {
      const c = camaraEditor(rect, o, 800, 600, {
        arriba: 50,
        abajo: 80,
        izquierda: 0,
        derecha: 0,
      });
      const v = aMetros(c, aPantalla(c, { x: 33.3, y: 12.1 }));
      expect(v.x).toBeCloseTo(33.3, 9);
      expect(v.y).toBeCloseTo(12.1, 9);
    }
  });

  it("zoom en un punto deja ese punto quieto", () => {
    const pos = zoomEnPunto(1, { x: 0, y: 0 }, { x: 200, y: 100 }, 2);
    expect({ x: 200 * 2 + pos.x, y: 100 * 2 + pos.y }).toEqual({ x: 200, y: 100 });
  });
});
