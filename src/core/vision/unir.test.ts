import { describe, expect, it } from "vitest";
import type { FotogramaVisto } from "./interpretar";
import { unirLoVisto } from "./unir";

const foto = (t: number, giro?: number): FotogramaVisto => ({
  t,
  personas: [],
  balon: null,
  foco: { x: 0.5, y: 0.5 },
  ...(giro !== undefined ? { giro } : {}),
});

describe("unir lo visto en varios vídeos de una parte", () => {
  it("pone los tiempos de la parte entera y sigue el giro", () => {
    const r = unirLoVisto([
      { duracion: 600, fotogramas: [foto(0, 0), foto(599, 0.4)], recortes: [] },
      {
        duracion: 300,
        fotogramas: [foto(0, 0), foto(10, -0.2)],
        recortes: [{ id: "1.2-0-0", t: 30, color: [1, 2, 3], imagen: new Blob() }],
      },
    ]);
    expect(r.duracion).toBe(900);
    expect(r.fotogramas.map((f) => f.t)).toEqual([0, 599, 600, 610]);
    expect(r.fotogramas.map((f) => f.giro)).toEqual([0, 0.4, 0.4, 0.2]);
    expect(r.recortes[0]!.t).toBe(630);
  });
  it("con un solo vídeo lo deja igual", () => {
    const uno = { duracion: 60, fotogramas: [foto(5)], recortes: [] };
    expect(unirLoVisto([uno])).toEqual({ duracion: 60, fotogramas: [foto(5)], recortes: [] });
  });
});
