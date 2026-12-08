import { describe, expect, it } from "vitest";
import {
  controlCurvaPorDefecto,
  controlDesdeMedio,
  direccionFinal,
  direccionInicial,
  longitud,
  muestrear,
  ondular,
  puntoMedio,
  punta,
  recortarFinal,
  recortarInicio,
} from "./flechas";

describe("flechas", () => {
  const recta = { desde: { x: 0, y: 0 }, hasta: { x: 10, y: 0 } };

  it("una flecha sin control es recta", () => {
    expect(muestrear(recta)).toEqual([recta.desde, recta.hasta]);
    expect(puntoMedio(recta)).toEqual({ x: 5, y: 0 });
  });

  it("el control calculado hace que la curva pase por el asa del medio", () => {
    const medio = { x: 5, y: 4 };
    const control = controlDesdeMedio(recta.desde, recta.hasta, medio);
    const m = puntoMedio({ ...recta, control });
    expect(m.x).toBeCloseTo(5, 9);
    expect(m.y).toBeCloseTo(4, 9);
  });

  it("recortar el final acorta la longitud lo pedido", () => {
    const pts = muestrear({ ...recta, control: { x: 5, y: 5 } }, 64);
    const l = longitud(pts);
    expect(longitud(recortarFinal(pts, 1.5))).toBeCloseTo(l - 1.5, 6);
  });

  it("la punta apunta en la dirección final", () => {
    const d = direccionFinal(recta);
    expect(d).toEqual({ x: 1, y: 0 });
    const [v, a, b] = punta(recta.hasta, d, 2, 2);
    expect(v).toEqual({ x: 10, y: 0 });
    expect(a.x).toBeCloseTo(8);
    expect(b.x).toBeCloseTo(8);
    expect(Math.abs(a.y - b.y)).toBeCloseTo(2);
  });

  it("la conducción ondula pero empieza y acaba sobre la línea", () => {
    const pts = ondular([recta.desde, recta.hasta], 0.5, 2);
    expect(pts[0]!.y).toBeCloseTo(0, 6);
    expect(pts.at(-1)).toEqual(recta.hasta);
    expect(Math.max(...pts.map((p) => Math.abs(p.y)))).toBeGreaterThan(0.3);
    expect(Math.max(...pts.map((p) => Math.abs(p.y)))).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  it("recortar el inicio deja el final intacto", () => {
    const pts = muestrear({ ...recta, control: { x: 5, y: 5 } }, 64);
    const r = recortarInicio(pts, 1);
    expect(longitud(r)).toBeCloseTo(longitud(pts) - 1, 6);
    expect(r.at(-1)).toEqual(pts.at(-1));
  });

  it("la punta inicial apunta hacia fuera", () => {
    expect(direccionInicial(recta)).toEqual({ x: -1, y: 0 });
  });

  it("curvar por defecto aparta el medio un 20 % del largo", () => {
    const control = controlCurvaPorDefecto(recta.desde, recta.hasta);
    const m = puntoMedio({ ...recta, control });
    expect(m.x).toBeCloseTo(5, 9);
    expect(Math.abs(m.y)).toBeCloseTo(2, 9);
  });
});
