import { describe, expect, it } from "vitest";
import { agruparMomentos, describirMomento, tramoDeMomento } from "./momentos";
import { crearEvento } from "./partido";

describe("momentos: jugadas que van en el mismo clip", () => {
  it("junta las jugadas seguidas y separa las lejanas", () => {
    const perdida = crearEvento("p", 1, 30, "perdida");
    const robo = crearEvento("p", 1, 31, "recuperacion");
    const otra = crearEvento("p", 1, 80, "perdida");
    const segunda = crearEvento("p", 2, 31, "perdida");
    const m = agruparMomentos([otra, robo, segunda, perdida]);
    expect(m.map((x) => x.length)).toEqual([2, 1, 1]);
    expect(describirMomento(m[0]!)).toBe("1ª 0:30 · Pérdida → Recuperación");
    expect(tramoDeMomento(m[0]!, 1500)).toEqual({ inicio: 22, fin: 35 });
  });

  it("no hace momentos eternos aunque haya jugadas cada pocos segundos", () => {
    const seguidas = [0, 5, 10, 15, 20].map((t) => crearEvento("p", 1, 100 + t, "perdida"));
    expect(agruparMomentos(seguidas).map((x) => x.length)).toEqual([4, 1]);
  });
});
