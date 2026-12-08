import { describe, expect, it } from "vitest";
import { MODULOS_SUITE, hashDe, leerRuta } from "./rutas";

describe("rutas", () => {
  it("sin hash, #/pizarra o desconocido es la pizarra (Mis ejercicios)", () => {
    expect(leerRuta("")).toEqual({ vista: "biblioteca" });
    expect(leerRuta("#/pizarra")).toEqual({ vista: "biblioteca" });
    expect(leerRuta("#/otra")).toEqual({ vista: "biblioteca" });
  });

  it("lee y escribe la ruta de un ejercicio", () => {
    const r = { vista: "ejercicio", id: "1f0c-ab_9" } as const;
    expect(leerRuta(hashDe(r))).toEqual(r);
  });

  it("lee y escribe la ruta de un partido", () => {
    const r = { vista: "partido", id: "a1-b2" } as const;
    expect(hashDe(r)).toBe("#/partidos/a1-b2");
    expect(leerRuta(hashDe(r))).toEqual(r);
  });

  it("cada sección de la suite tiene su ruta", () => {
    for (const modulo of MODULOS_SUITE) {
      const r = { vista: "modulo", modulo } as const;
      expect(hashDe(r)).toBe(`#/${modulo}`);
      expect(leerRuta(hashDe(r))).toEqual(r);
    }
  });
});
