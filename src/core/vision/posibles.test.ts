import { describe, expect, it } from "vitest";
import type { FotogramaVisto } from "./interpretar";
import { leerMemoria, unirMemoria } from "./memoria";
import { MODELO_INICIAL } from "./modeloInicial";
import {
  entrenarTipo,
  matrizDeRasgos,
  N_RASGOS,
  proponer,
  rasgosDeFotograma,
  VENTANAS,
} from "./posibles";

const persona = (x: number) => ({ x, y: 0.4, ancho: 0.02, alto: 0.06, color: null });
/** Un partido de 4 min a 3 fps: jugadores repartidos, salvo «córners» (todos juntos) en `juntos`. */
function partido(juntos: number[], segundos = 240): FotogramaVisto[] {
  const fs: FotogramaVisto[] = [];
  for (let i = 0; i < segundos * 3; i++) {
    const t = i / 3;
    const enCorner = juntos.some((c) => t >= c - 6 && t <= c + 2);
    const xs = enCorner
      ? [0.8, 0.81, 0.82, 0.83, 0.84]
      : [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.3, 0.6, 0.15 + (i % 5) * 0.1];
    fs.push({ t, personas: xs.map(persona), balon: null, foco: { x: 0.5, y: 0.5 }, giro: 0 });
  }
  return fs;
}

describe("posibles córners y tiros", () => {
  it("rasgos de un fotograma", () => {
    const r = rasgosDeFotograma(
      {
        t: 0,
        personas: [persona(0.5), persona(0.52), persona(0.9)],
        balon: { x: 0.5, y: 0.3 },
        foco: { x: 0.5, y: 0.5 },
        giro: 0.2,
      },
      { t: 0, personas: [], balon: null, foco: { x: 0.5, y: 0.5 }, giro: 0.1 },
    );
    expect(r[0]).toBe(3); // personas
    expect(r[1]).toBe(2); // amontonadas
    expect(r[3]).toBeCloseTo(0.43); // pies
    expect(r[4]).toBe(1); // balón arriba
    expect(r[5]).toBeCloseTo(0.1); // giro
  });

  it("una fila por segundo con 6 rasgos × 8 ventanas", () => {
    const { t, x } = matrizDeRasgos(partido([60]));
    expect(t.length).toBe(240);
    expect(x[0]!.length).toBe(N_RASGOS * VENTANAS.length);
  });

  it("entrenado con córners de jugadores amontonados, los encuentra en otro partido", () => {
    const base = { b: -3, w: new Array<number>(48).fill(0) };
    const r = entrenarTipo(
      [{ fotogramas: partido([100, 300, 500], 600), si: [100, 300, 500], no: [] }],
      base,
      {
        vueltas: 200,
        ancla: 1,
      },
    );
    expect(r.ejemplos).toBe(3);
    const modelo = { ...MODELO_INICIAL, pesos: { ...MODELO_INICIAL.pesos, corner: r } };
    const ps = proponer(1, partido([150, 450], 600), modelo, [], [], ["corner"]);
    expect(ps.some((p) => Math.abs(p.t - 150) <= 5)).toBe(true);
    expect(ps.some((p) => Math.abs(p.t - 450) <= 5)).toBe(true);
    // Lo ya marcado o descartado no se vuelve a proponer.
    const sin = proponer(
      1,
      partido([150, 450], 600),
      modelo,
      [{ parte: 1, t: 151, tipo: "corner" }],
      [{ parte: 1, t: 449, tipo: "cornerRival" }],
      ["corner"],
    );
    expect(sin.some((p) => Math.abs(p.t - 150) <= 5 || Math.abs(p.t - 450) <= 5)).toBe(false);
  });

  it("propone unos pocos por minuto y nada en un vídeo muy corto", () => {
    const ps = proponer(1, partido([]), MODELO_INICIAL, [], []);
    expect(ps.filter((p) => p.tipo === "corner").length).toBe(Math.round(0.34 * 4));
    expect(proponer(1, partido([]).slice(0, 60), MODELO_INICIAL, [], [])).toEqual([]);
  });

  it("lo aprendido viaja en el archivo de memoria", () => {
    const base = {
      tipo: "memoria-ia-pizarra" as const,
      version: 1 as const,
      creada: 1,
      equipos: {},
      ajustes: null,
    };
    const texto = JSON.stringify({ ...base, posibles: MODELO_INICIAL });
    expect(leerMemoria(texto)?.posibles?.ejemplos.corner).toBe(13);
    expect(
      leerMemoria(JSON.stringify({ ...base, posibles: { version: 1, pesos: {} } }))?.posibles,
    ).toBeUndefined();
    expect(unirMemoria(base, { ...base, posibles: MODELO_INICIAL }).posibles).toBe(MODELO_INICIAL);
  });
});
