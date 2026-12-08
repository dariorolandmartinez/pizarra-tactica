import { describe, expect, it } from "vitest";
import { normalizarPizarra } from "./normalizar";
import { crearCampo, crearPizarraVacia, marcasDe, nombreCampo } from "./pizarra";

describe("espacio libre", () => {
  it("es césped sin ninguna línea, con sus medidas", () => {
    const campo = crearCampo("libre", { largo: 30, ancho: 20 });
    expect(marcasDe(campo)).toMatchObject({ marcas: false, contorno: false });
    expect(nombreCampo(campo)).toBe("Espacio libre · 30 × 20 m");
  });

  it("lo guardado como «césped liso» se abre como espacio libre con sus medidas", () => {
    const doc = { ...crearPizarraVacia("f7"), campo: { tipo: "cesped", largo: 50, ancho: 35 } };
    expect(normalizarPizarra(JSON.parse(JSON.stringify(doc)))?.campo).toEqual({
      tipo: "libre",
      largo: 50,
      ancho: 35,
    });
  });
});
