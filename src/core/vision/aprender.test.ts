import { describe, expect, it } from "vitest";
import { crearEvento } from "../partidos/partido";
import type { RGB } from "./color";
import { clasificarColor, ejemplosSuficientes, equiposConEjemplos } from "./equipos";
import {
  fusionarEventosIA,
  interpretarParte,
  modeloDeEquipos,
  type FotogramaVisto,
} from "./interpretar";

const granate: RGB = [100, 70, 85];
const blanco: RGB = [150, 155, 175];
const gris: RGB = [118, 111, 103];

describe("la IA aprende los equipos de los ejemplos", () => {
  it("con ejemplos señalados clasifica bien lo que antes era dudoso", () => {
    const vistos: RGB[] = [
      ...Array.from({ length: 30 }, (_, i): RGB => [100 + (i % 6), 70, 85 - (i % 4)]),
      ...Array.from({ length: 30 }, (_, i): RGB => [150, 155 + (i % 5), 175]),
      ...Array.from({ length: 20 }, (_, i): RGB => [118 + (i % 3), 111, 103]),
    ];
    const ejemplos = [
      { equipo: "nosotros" as const, color: granate },
      { equipo: "nosotros" as const, color: [112, 100, 98] as RGB }, // granate al sol
      { equipo: "rival" as const, color: blanco },
      { equipo: "rival" as const, color: [140, 145, 160] as RGB },
    ];
    expect(ejemplosSuficientes(ejemplos)).toBe(true);
    const m = equiposConEjemplos(vistos, ejemplos);
    expect(clasificarColor([102, 71, 84], m)).toBe("nosotros");
    expect(clasificarColor([150, 158, 175], m)).toBe("rival");
    expect(clasificarColor(gris, m)).toBe("nosotros"); // el gris cálido se parece al granate al sol
    expect(ejemplosSuficientes(ejemplos.slice(0, 3))).toBe(false);
  });

  it("interpreta una parte y, al volver a hacerlo, conserva lo que Darío puso", () => {
    const fot = (t: number, cerca: RGB): FotogramaVisto => ({
      t,
      balon: null,
      foco: { x: 0.5, y: 0.6 },
      personas: [
        { x: 0.5, y: 0.55, ancho: 0.02, alto: 0.08, color: cerca },
        { x: 0.52, y: 0.55, ancho: 0.02, alto: 0.08, color: cerca },
        { x: 0.9, y: 0.5, ancho: 0.02, alto: 0.08, color: blanco },
        { x: 0.1, y: 0.5, ancho: 0.02, alto: 0.08, color: granate },
      ],
    });
    const fotogramas = [
      ...Array.from({ length: 20 }, (_, i) => fot(i * 0.33, granate)),
      ...Array.from({ length: 20 }, (_, i) => fot(6.6 + i * 0.33, blanco)),
    ];
    const vision = { partidoId: "p", parte: 1 as const, fotogramas };
    const modelo = modeloDeEquipos(
      [vision],
      { nosotros: "#dc2626", rival: "#ffffff", portero: "#facc15" },
      [
        { equipo: "nosotros", color: granate },
        { equipo: "nosotros", color: granate },
        { equipo: "rival", color: blanco },
        { equipo: "rival", color: blanco },
      ],
    );
    const r = interpretarParte(vision, modelo, crearEvento);
    const perdida = r.eventos.find((e) => e.tipo === "perdida");
    expect(perdida).toBeDefined();
    expect(r.reparto.nosotros).toBeGreaterThan(0.3);

    const conLoSuyo = { ...perdida!, zona: "rival" as const, etiquetas: ["central conduce"] };
    const otraVez = interpretarParte(vision, modelo, crearEvento).eventos;
    const fusion = fusionarEventosIA([conLoSuyo], otraVez);
    const misma = fusion.find((e) => e.tipo === "perdida")!;
    expect(misma.id).toBe(perdida!.id);
    expect(misma.zona).toBe("rival");
    expect(misma.etiquetas).toContain("central conduce");
  });
});

describe("entrenar con las revisiones", () => {
  it("encuentra ajustes que quitan lo que Darío borró y mantienen lo bueno", async () => {
    const { entrenarAjustes, verdadDe } = await import("./entrenar");
    const fot = (t: number, cerca: RGB): FotogramaVisto => ({
      t,
      balon: null,
      foco: { x: 0.5, y: 0.6 },
      personas: [
        { x: 0.5, y: 0.55, ancho: 0.02, alto: 0.08, color: cerca },
        { x: 0.52, y: 0.55, ancho: 0.02, alto: 0.08, color: cerca },
        { x: 0.9, y: 0.5, ancho: 0.02, alto: 0.08, color: blanco },
        { x: 0.1, y: 0.5, ancho: 0.02, alto: 0.08, color: granate },
      ],
    });
    // Nosotros 0–3 s, fogonazo del rival 3–4,8 s, nosotros hasta 8 s, rival de verdad desde 8 s.
    const fotogramas: FotogramaVisto[] = [];
    for (let t = 0; t < 14; t += 0.33) {
      const rival = (t >= 3 && t < 4.8) || t >= 8;
      fotogramas.push(fot(t, rival ? blanco : granate));
    }
    const vision = { partidoId: "p", parte: 1 as const, fotogramas };
    const ejemplos = [
      { equipo: "nosotros" as const, color: granate },
      { equipo: "nosotros" as const, color: granate },
      { equipo: "rival" as const, color: blanco },
      { equipo: "rival" as const, color: blanco },
    ];
    const modelo = modeloDeEquipos(
      [vision],
      { nosotros: "#dc2626", rival: "#ffffff", portero: "#facc15" },
      ejemplos,
    );
    const ia = interpretarParte(vision, modelo, crearEvento).eventos;
    const perdidas = ia.filter((e) => e.tipo === "perdida");
    expect(perdidas.length).toBe(2); // la del fogonazo y la de verdad
    const buena = { ...perdidas.find((e) => e.t > 7)!, revision: "bien" as const };
    const verdad = verdadDe(
      [buena],
      [{ parte: 1, t: perdidas.find((e) => e.t < 5)!.t, tipo: "perdida" }],
    );
    const r = await entrenarAjustes([vision], modelo, verdad, crearEvento);
    expect(r.antes.fallos).toBe(1);
    expect(r.despues.fallos).toBe(0);
    expect(r.despues.aciertos).toBe(1);
    expect(r.ajustes.minimo).toBeGreaterThan(1);
  });
});

describe("memoria de la IA en un archivo", () => {
  it("se guarda, se lee y se une; rechaza lo que no es", async () => {
    const { leerMemoria, unirMemoria } = await import("./memoria");
    const m = {
      tipo: "memoria-ia-pizarra" as const,
      version: 1 as const,
      creada: 5,
      equipos: { "#dc2626|#ffffff": [{ equipo: "nosotros" as const, color: [1, 2, 3] as const }] },
      ajustes: { hueco: 2, minimo: 1, radioFoco: 0.15, vecinos: 3 },
    };
    const leida = leerMemoria(JSON.stringify(m));
    expect(leida).toEqual(m);
    expect(leerMemoria("hola")).toBeNull();
    expect(leerMemoria(JSON.stringify({ tipo: "otra" }))).toBeNull();
    const vacia = { ...m, equipos: {}, ajustes: null };
    expect(unirMemoria(vacia, leida!).ajustes?.hueco).toBe(2);
    expect(Object.keys(unirMemoria(vacia, leida!).equipos)).toEqual(["#dc2626|#ffffff"]);
  });
});

describe("campo por el giro de la cámara", () => {
  it("pone el campo a las jugadas y respeta el que puso Darío", async () => {
    const { conCampoPorGiro, fusionarEventosIA: fusionar } = await import("./interpretar");
    const fotogramas: FotogramaVisto[] = Array.from({ length: 40 }, (_, i) => ({
      t: i,
      balon: null,
      foco: { x: 0.5, y: 0.5 },
      personas: [],
      giro: i < 20 ? -1 : 1, // primero mira a la izquierda, luego a la derecha
    }));
    const perdidaIzq = crearEvento("p", 1, 5, "perdida");
    const perdidaDer = crearEvento("p", 1, 30, "perdida");
    const [a, b] = conCampoPorGiro([perdidaIzq, perdidaDer], fotogramas, "derecha");
    expect(a!.zona).toBe("propio");
    expect(b!.zona).toBe("rival");
    expect(a!.zonaAuto).toBe(true);
    // Si se cambia hacia dónde atacamos, el campo calculado cambia; el que puso Darío, no.
    const [c] = conCampoPorGiro([perdidaIzq], fotogramas, "izquierda");
    const viejo = { ...a!, fuente: "ia" as const };
    expect(fusionar([viejo], [{ ...c!, fuente: "ia" }])[0]!.zona).toBe("rival");
    const manual = { ...a!, fuente: "ia" as const, zona: "propio" as const, zonaAuto: undefined };
    expect(fusionar([manual], [{ ...c!, fuente: "ia" }])[0]!.zona).toBe("propio");
  });
});
