import { describe, expect, it } from "vitest";
import type { FotogramaVisto } from "./interpretar";
import { equiposPorSeguimiento, fotogramasAjenos, seguirPersonas } from "./seguimiento";

const p = (x: number, y = 0.4) => ({ x, y, ancho: 0.02, alto: 0.06, color: null });
const f = (t: number, xs: number[], giro = 0, verde?: number): FotogramaVisto => ({
  t,
  personas: xs.map((x) => p(x)),
  balon: null,
  foco: { x: 0.5, y: 0.5 },
  giro,
  ...(verde !== undefined ? { verde } : {}),
});

describe("seguir jugadores", () => {
  it("sigue a cada uno aunque cambien de orden en la lista", () => {
    const pistas = seguirPersonas([f(0, [0.2, 0.6]), f(0.33, [0.61, 0.21]), f(0.66, [0.22, 0.62])]);
    expect(pistas[1]).toEqual([pistas[0]![1], pistas[0]![0]]);
    expect(pistas[2]).toEqual(pistas[0]);
  });

  it("compensa el giro de la cámara", () => {
    // La cámara gira 0,2 anchos a la derecha: el jugador aparece 0,2 más a la izquierda.
    const pistas = seguirPersonas([f(0, [0.5]), f(0.33, [0.3], 0.2)]);
    expect(pistas[1]![0]).toBe(pistas[0]![0]);
    // Sin compensar, el salto sería demasiado grande y sería otro jugador.
    const sin = seguirPersonas([f(0, [0.5]), f(0.33, [0.3], 0)]);
    expect(sin[1]![0]).not.toBe(sin[0]![0]);
  });

  it("no une a dos jugadores de camisetas distintas que se cruzan", () => {
    const rojo = { ...p(0.5), color: [180, 40, 40] as const };
    const azul = { ...p(0.51), color: [40, 60, 180] as const };
    const base = { balon: null, foco: { x: 0.5, y: 0.5 }, giro: 0 };
    const pistas = seguirPersonas([
      { t: 0, personas: [rojo], ...base },
      { t: 0.33, personas: [azul], ...base },
    ]);
    expect(pistas[1]![0]).not.toBe(pistas[0]![0]);
  });

  it("lo pierde si deja de verse más de 1,2 s", () => {
    const pistas = seguirPersonas([f(0, [0.5]), f(2, [0.5])]);
    expect(pistas[1]![0]).not.toBe(pistas[0]![0]);
  });

  it("el equipo se decide por votación de toda la pista", () => {
    const pistas = [[0], [0], [0], [0]];
    const equipos = equiposPorSeguimiento(pistas, [["nosotros"], [null], ["rival"], ["nosotros"]]);
    expect(equipos.map((e) => e[0])).toEqual(["nosotros", "nosotros", "nosotros", "nosotros"]);
    // Un solo voto no basta: se queda lo de cada imagen.
    expect(equiposPorSeguimiento([[1], [1]], [["rival"], [null]])).toEqual([["rival"], ["otro"]]);
  });
});

describe("imágenes que no son nuestro partido", () => {
  it("se quitan si casi nadie es de nuestros equipos o no hay césped, por mayoría en ±2 s", () => {
    const fs: FotogramaVisto[] = [];
    const eq: ("nosotros" | "rival" | "otro")[][] = [];
    for (let i = 0; i < 30; i++) {
      const t = i / 3;
      fs.push(f(t, [0.1, 0.3, 0.5, 0.7], 0, t >= 8 ? 0.05 : 0.6));
      const otroPartido = t >= 3 && t < 6;
      eq.push(
        otroPartido ? ["otro", "otro", "otro", "rival"] : ["nosotros", "rival", "nosotros", "otro"],
      );
    }
    const ajenos = fotogramasAjenos(fs, eq);
    expect(ajenos[3]).toBe(false); // segundo 1: nuestro partido
    expect(ajenos[13]).toBe(true); // otro partido
    expect(ajenos[27]).toBe(true); // sin césped
  });

  it("no hace caso del «cesped» antiguo (el césped al sol salía como flúor)", () => {
    const fs = Array.from({ length: 12 }, (_, i) => ({
      ...f(i / 3, [0.1, 0.3, 0.5]),
      cesped: 0.05,
    }));
    const eq = fs.map(() => ["nosotros", "rival", "nosotros"] as ("nosotros" | "rival")[]);
    expect(fotogramasAjenos(fs, eq).some(Boolean)).toBe(false);
  });
});
