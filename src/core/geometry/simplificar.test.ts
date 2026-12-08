import { describe, expect, it } from "vitest";
import { simplificar } from "./simplificar";

describe("simplificar", () => {
  it("una recta con muchos puntos se queda en sus extremos", () => {
    const pts = Array.from({ length: 50 }, (_, i) => ({ x: i, y: 0.001 * Math.sin(i) }));
    expect(simplificar(pts, 0.05)).toEqual([pts[0], pts[49]]);
  });

  it("conserva las esquinas", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 5, y: 0.01 },
      { x: 10, y: 0 },
      { x: 10, y: 5 },
      { x: 10, y: 10 },
    ];
    expect(simplificar(pts, 0.1)).toEqual([pts[0], pts[2], pts[4]]);
  });
});
