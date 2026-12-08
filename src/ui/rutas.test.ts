import { describe, expect, it } from "vitest";
import { hashDe, leerRuta } from "./rutas";

describe("rutas", () => {
  it("sin hash o desconocido es la biblioteca", () => {
    expect(leerRuta("")).toEqual({ vista: "biblioteca" });
    expect(leerRuta("#/otra")).toEqual({ vista: "biblioteca" });
  });

  it("lee y escribe la ruta de un ejercicio", () => {
    const r = { vista: "ejercicio", id: "1f0c-ab_9" } as const;
    expect(leerRuta(hashDe(r))).toEqual(r);
  });
});
