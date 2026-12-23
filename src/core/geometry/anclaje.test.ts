import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { estadoAnimado, estadoDePaso, TIEMPOS } from "../engine/animacion";
import { PRESETS_JUGADORES } from "../model/elementos";
import { normalizarPizarra } from "../model/normalizar";
import {
  anadirElemento,
  anadirFlecha,
  anadirPaso,
  borrar,
  crearElemento,
  crearFlecha,
  duplicar,
  moverEnPaso,
  type Receta,
} from "../model/operaciones";
import { crearPizarraVacia, factorTamano, type Pizarra } from "../model/pizarra";
import {
  anclaEn,
  cambiosAlEditar,
  esAnclable,
  radioAncla,
  resolverFlecha,
  soltarFlecha,
} from "./anclaje";

const aplicar = (p: Pizarra, ...recetas: Receta[]): Pizarra =>
  recetas.reduce((acc, r) => produce(acc, r as (d: unknown) => void), p);

/** Pase de A a B, pegado a los dos; en el paso 2 B se va 10 m más allá. */
function pase() {
  let p = crearPizarraVacia("f7");
  const a = crearElemento(p, PRESETS_JUGADORES[0]!, { x: 10, y: 10 });
  const b = crearElemento(p, PRESETS_JUGADORES[0]!, { x: 30, y: 10 });
  const f = crearFlecha("pase", { x: 10, y: 10 }, { x: 30, y: 10 }, "#fff", undefined, {
    desdeId: a.id,
    hastaId: b.id,
  });
  p = aplicar(p, anadirElemento(a), anadirElemento(b), anadirFlecha(f));
  p = aplicar(p, anadirPaso(p, 0).receta);
  p = aplicar(p, moverEnPaso(b.id, { x: 30, y: 20 }, 1));
  return { p, a: a.id, b: b.id, f: f.id };
}

describe("flechas pegadas a jugadores", () => {
  it("sale del borde de la ficha y sigue al jugador en cada paso", () => {
    const { p, a } = pase();
    const r = radioAncla(
      p.elementos.find((e) => e.id === a)!,
      factorTamano(p.campo),
    );
    const paso1 = estadoDePaso(p, 0).flechas[0]!.f;
    expect(paso1.desde.x).toBeCloseTo(10 + r, 6);
    expect(paso1.hasta.x).toBeCloseTo(30 - r, 6);
    const paso2 = estadoDePaso(p, 1).flechas[0]!.f;
    // B está ahora en (30, 20): la punta apunta allí, a un radio de su centro.
    expect(Math.hypot(paso2.hasta.x - 30, paso2.hasta.y - 20)).toBeCloseTo(r, 6);
  });

  it("también en la animación (lo mismo que el vídeo)", () => {
    const { p } = pase();
    const mitad = estadoAnimado(p, TIEMPOS.esperaInicial + 0.75).flechas[0]?.f;
    expect(mitad).toBeDefined();
    expect(mitad!.hasta.y).toBeGreaterThan(10.5);
    expect(mitad!.hasta.y).toBeLessThan(19.5);
  });

  it("la curva gira y se estira con los extremos", () => {
    const f = {
      ...crearFlecha("pase", { x: 0, y: 0 }, { x: 10, y: 0 }),
      control: { x: 5, y: 3 },
      desdeId: "a",
      hastaId: "b",
    };
    const r = resolverFlecha(f, (id) =>
      id === "a" ? { x: 0, y: 0, radio: 0 } : { x: 0, y: 20, radio: 0 },
    );
    // Segmento girado 90° y el doble de largo: el control (medio + 3 de lado) pasa a (-6, 10).
    expect(r.control!.x).toBeCloseTo(-6, 6);
    expect(r.control!.y).toBeCloseTo(10, 6);
  });

  it("sin el elemento, se queda como estaba; sin anclas, igual que antes", () => {
    const f = { ...crearFlecha("pase", { x: 1, y: 2 }, { x: 3, y: 4 }), hastaId: "no-existe" };
    expect(resolverFlecha(f, () => undefined)).toEqual(f);
    const suelta = crearFlecha("pase", { x: 1, y: 2 }, { x: 3, y: 4 });
    expect(resolverFlecha(suelta, () => ({ x: 9, y: 9, radio: 1 }))).toBe(suelta);
  });

  it("solo se pega a jugadores y balón, al más cercano bajo el dedo", () => {
    expect(esAnclable({ tipo: "jugador" })).toBe(true);
    expect(esAnclable({ tipo: "balon" })).toBe(true);
    expect(esAnclable({ tipo: "cono" })).toBe(false);
    const c = [
      { id: "a", x: 0, y: 0, radio: 1 },
      { id: "b", x: 1.5, y: 0, radio: 1 },
    ];
    expect(anclaEn({ x: 0.9, y: 0 }, c)).toBe("b");
    expect(anclaEn({ x: 5, y: 0 }, c)).toBeNull();
    expect(anclaEn({ x: 2.8, y: 0 }, c, 0.5)).toBe("b");
  });

  it("al borrar el jugador la flecha se suelta; al duplicarla, la copia va suelta", () => {
    const { p, b, f } = pase();
    const sinB = aplicar(p, borrar([b]));
    expect(sinB.flechas[0]!.hastaId).toBeUndefined();
    expect(sinB.flechas[0]!.desdeId).toBeDefined();
    const { receta } = duplicar(p, [f], { x: 2, y: 2 });
    const copia = aplicar(p, receta).flechas[1]!;
    expect(copia.desdeId).toBeUndefined();
    expect(copia.hastaId).toBeUndefined();
  });

  it("se guarda y se lee (normalizar) con sus anclas", () => {
    const { p, a, b } = pase();
    const leida = normalizarPizarra(JSON.parse(JSON.stringify(p)))!;
    expect(leida.flechas[0]).toMatchObject({ desdeId: a, hastaId: b });
  });
});

describe("editar una flecha pegada", () => {
  const c = [
    { id: "a", x: 0, y: 0, radio: 1 },
    { id: "b", x: 20, y: 0, radio: 1 },
    { id: "c", x: 20, y: 10, radio: 1 },
  ];
  const f = { ...crearFlecha("pase", { x: 0, y: 0 }, { x: 20, y: 0 }), desdeId: "a", hastaId: "b" };
  const vista = resolverFlecha(f, (id) => c.find((x) => x.id === id));

  it("mover la punta a otro jugador la pega a él; el inicio sigue pegado", () => {
    const r = cambiosAlEditar(f, vista, { desde: vista.desde, hasta: { x: 19.6, y: 9.5 } }, c, 0.5);
    expect(r).toMatchObject({
      desdeId: "a",
      hastaId: "c",
      desde: { x: 0, y: 0 },
      hasta: { x: 20, y: 10 },
    });
  });

  it("soltarla en el césped la suelta; «Soltar» la deja como se ve", () => {
    const r = cambiosAlEditar(f, vista, { desde: vista.desde, hasta: { x: 10, y: 15 } }, c, 0.5);
    expect(r.hastaId).toBeUndefined();
    expect(r.hasta).toEqual({ x: 10, y: 15 });
    expect(soltarFlecha(vista)).toMatchObject({
      desde: vista.desde,
      hasta: vista.hasta,
      desdeId: undefined,
    });
  });
});
