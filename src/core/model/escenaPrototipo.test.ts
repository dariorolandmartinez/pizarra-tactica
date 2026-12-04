import { describe, expect, it } from "vitest";
import { CAMPO_F11 } from "../geometry/campo";
import { crearFichasPrototipo, posicionesEjemploA, posicionesEjemploB } from "./escenaPrototipo";

describe("escena del prototipo", () => {
  const fichas = crearFichasPrototipo();

  it("tiene 22 jugadores y un balón con ids únicos", () => {
    expect(fichas.filter((f) => f.tipo === "jugador")).toHaveLength(22);
    expect(fichas.filter((f) => f.tipo === "balon")).toHaveLength(1);
    expect(new Set(fichas.map((f) => f.id)).size).toBe(23);
  });

  it("cada equipo tiene un único portero", () => {
    for (const equipo of ["local", "visitante"] as const) {
      const porteros = fichas.filter(
        (f) => f.tipo === "jugador" && f.equipo === equipo && f.portero,
      );
      expect(porteros).toHaveLength(1);
    }
  });

  it("A y B tienen posición para todas las fichas y dentro del campo", () => {
    for (const pos of [posicionesEjemploA(), posicionesEjemploB()]) {
      for (const f of fichas) {
        const p = pos[f.id];
        expect(p, f.id).toBeDefined();
        expect(p!.x).toBeGreaterThanOrEqual(0);
        expect(p!.x).toBeLessThanOrEqual(CAMPO_F11.largo);
        expect(p!.y).toBeGreaterThanOrEqual(0);
        expect(p!.y).toBeLessThanOrEqual(CAMPO_F11.ancho);
      }
    }
  });
});
