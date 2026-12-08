import { describe, expect, it } from "vitest";
import { produce } from "immer";
import {
  PRESETS_JUGADORES,
  PRESETS_MATERIAL,
  colorTextoSobre,
  enOrdenDeDibujo,
  siguienteDorsal,
} from "./elementos";
import { normalizarPizarra } from "./normalizar";
import {
  anadirElemento,
  anadirFlecha,
  borrar,
  cambiarCampo,
  crearElemento,
  crearFlecha,
  duplicar,
  estaVacia,
  vaciar,
  type Receta,
} from "./operaciones";
import { crearCampo, crearPizarraVacia, factorTamano, type Pizarra } from "./pizarra";

const aplicar = (p: Pizarra, ...recetas: Receta[]): Pizarra =>
  recetas.reduce((acc, r) => produce(acc, r as (d: unknown) => void), p);

const azul = PRESETS_JUGADORES[0]!;
const rojo = PRESETS_JUGADORES[1]!;
const cono = PRESETS_MATERIAL.find((p) => p.tipo === "cono")!;

describe("pizarra vacía", () => {
  it("empieza sin jugadores, material ni dibujos", () => {
    const p = crearPizarraVacia("f7");
    expect(estaVacia(p)).toBe(true);
    expect(p.campo).toEqual({ tipo: "f7", largo: 60, ancho: 40 });
    expect(p.vista).toBe("completo");
    expect(p.orientacion).toBe("auto");
  });

  it("el espacio libre respeta las medidas pedidas dentro de unos límites", () => {
    expect(crearCampo("libre", { largo: 30, ancho: 20 })).toEqual({
      tipo: "libre",
      largo: 30,
      ancho: 20,
    });
    expect(crearCampo("libre", { largo: 1, ancho: 999 })).toEqual({
      tipo: "libre",
      largo: 5,
      ancho: 120,
    });
  });

  it("las fichas son algo más grandes en proporción en campos pequeños", () => {
    expect(factorTamano(crearCampo("f11"))).toBeCloseTo(1);
    const f7 = factorTamano(crearCampo("f7"));
    expect(f7).toBeLessThan(1);
    expect(f7 / 1).toBeGreaterThan(60 / 105);
  });
});

describe("añadir elementos", () => {
  it("los jugadores reciben el dorsal libre más bajo de su color", () => {
    let p = crearPizarraVacia();
    const j1 = crearElemento(p, azul, { x: 10, y: 10 });
    p = aplicar(p, anadirElemento(j1));
    const j2 = crearElemento(p, azul, { x: 20, y: 10 });
    const r1 = crearElemento(p, rojo, { x: 30, y: 10 });
    expect(j1.dorsal).toBe("1");
    expect(j2.dorsal).toBe("2");
    expect(r1.dorsal).toBe("1");
  });

  it("reutiliza dorsales que han quedado libres", () => {
    const els = [
      {
        id: "a",
        tipo: "jugador",
        x: 0,
        y: 0,
        rotacion: 0,
        escala: 1,
        color: "#1d4ed8",
        dorsal: "1",
      },
      {
        id: "b",
        tipo: "jugador",
        x: 0,
        y: 0,
        rotacion: 0,
        escala: 1,
        color: "#1d4ed8",
        dorsal: "3",
      },
    ] as const;
    expect(siguienteDorsal(els, "#1D4ED8")).toBe("2");
  });

  it("el material no lleva dorsal", () => {
    const c = crearElemento(crearPizarraVacia(), cono, { x: 5, y: 5 });
    expect(c.dorsal).toBeUndefined();
    expect(c.color).toBe("#f97316");
  });

  it("las porterías se colocan mirando al centro del campo", () => {
    const p = crearPizarraVacia();
    const porteria = PRESETS_MATERIAL.find((x) => x.tipo === "porteria")!;
    expect(crearElemento(p, porteria, { x: 100, y: 34 }).rotacion).toBe(90);
    expect(crearElemento(p, porteria, { x: 5, y: 34 }).rotacion).toBe(270);
  });

  it("se dibuja el material debajo, luego jugadores y el balón encima", () => {
    const p = crearPizarraVacia();
    const balon = crearElemento(p, PRESETS_JUGADORES[4]!, { x: 0, y: 0 });
    const j = crearElemento(p, azul, { x: 0, y: 0 });
    const esc = crearElemento(
      p,
      PRESETS_MATERIAL.find((x) => x.tipo === "escalera")!,
      { x: 0, y: 0 },
    );
    expect(enOrdenDeDibujo([balon, j, esc]).map((e) => e.tipo)).toEqual([
      "escalera",
      "jugador",
      "balon",
    ]);
  });
});

describe("editar", () => {
  it("borrar quita elementos y flechas por id", () => {
    let p = crearPizarraVacia();
    const j = crearElemento(p, azul, { x: 1, y: 1 });
    const f = crearFlecha("pase", { x: 0, y: 0 }, { x: 10, y: 0 });
    p = aplicar(p, anadirElemento(j), anadirFlecha(f), borrar([j.id, f.id]));
    expect(estaVacia(p)).toBe(true);
  });

  it("duplicar desplaza la copia y le da otro dorsal", () => {
    let p = crearPizarraVacia();
    const j = crearElemento(p, azul, { x: 10, y: 10 });
    p = aplicar(p, anadirElemento(j));
    const { receta, nuevos } = duplicar(p, [j.id], { x: 2, y: 2 });
    p = aplicar(p, receta);
    expect(nuevos).toHaveLength(1);
    const copia = p.elementos.find((e) => e.id === nuevos[0])!;
    expect(copia).toMatchObject({ x: 12, y: 12, dorsal: "2", color: azul.color });
  });

  it("cambiar de F11 a F7 reescala todo en proporción", () => {
    let p = crearPizarraVacia("f11");
    const j = crearElemento(p, azul, { x: 52.5, y: 34 });
    const f = crearFlecha("pase", { x: 0, y: 0 }, { x: 105, y: 68 });
    p = aplicar(p, anadirElemento(j), anadirFlecha(f), cambiarCampo(crearCampo("f7")));
    expect(p.campo.tipo).toBe("f7");
    expect(p.elementos[0]).toMatchObject({ x: 30, y: 20 });
    expect(p.flechas[0]!.hasta).toEqual({ x: 60, y: 40 });
  });

  it("vaciar deja el campo como estaba", () => {
    let p = crearPizarraVacia("f7");
    p = aplicar(p, anadirElemento(crearElemento(p, cono, { x: 1, y: 1 })), vaciar);
    expect(estaVacia(p)).toBe(true);
    expect(p.campo.tipo).toBe("f7");
  });
});

describe("colores", () => {
  it("texto blanco sobre azul y rojo, oscuro sobre amarillo y blanco", () => {
    expect(colorTextoSobre("#1d4ed8")).toBe("#ffffff");
    expect(colorTextoSobre("#dc2626")).toBe("#ffffff");
    expect(colorTextoSobre("#facc15")).toBe("#111827");
    expect(colorTextoSobre("#ffffff")).toBe("#111827");
  });
});

describe("normalizarPizarra", () => {
  it("acepta una pizarra válida tal cual", () => {
    let p = crearPizarraVacia("f7");
    p = aplicar(p, anadirElemento(crearElemento(p, azul, { x: 3, y: 4 })));
    expect(normalizarPizarra(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it("descarta lo que no entiende sin romper", () => {
    const p = normalizarPizarra({
      schemaVersion: 1,
      id: "x",
      campo: { tipo: "raro" },
      elementos: [
        { id: "a", tipo: "nave", x: 1, y: 1 },
        { id: "b", tipo: "cono", x: 2, y: 3, color: "rojo" },
      ],
      flechas: [{ id: "f", tipo: "pase", desde: { x: 0, y: 0 } }],
    });
    expect(p?.campo.tipo).toBe("f11");
    expect(p?.elementos).toHaveLength(1);
    expect(p?.elementos[0]?.color).toBe("#f97316");
    expect(p?.flechas).toHaveLength(0);
  });

  it("rechaza lo que no es una pizarra", () => {
    expect(normalizarPizarra(null)).toBeNull();
    expect(normalizarPizarra({ id: "x", schemaVersion: 99 })).toBeNull();
  });
});
