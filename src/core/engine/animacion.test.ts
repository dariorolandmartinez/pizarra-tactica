import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { PRESETS_JUGADORES } from "../model/elementos";
import {
  anadirElemento,
  anadirFlecha,
  anadirPaso,
  crearElemento,
  crearFlecha,
  moverEnPaso,
  type Receta,
} from "../model/operaciones";
import { crearPizarraVacia, type Pizarra } from "../model/pizarra";
import {
  TIEMPOS,
  duracionTotal,
  estadoAnimado,
  estadoDePaso,
  inicioDePaso,
  lerpAngulo,
  lineaDeTiempo,
  suavizar,
} from "./animacion";

const aplicar = (p: Pizarra, ...recetas: Receta[]): Pizarra =>
  recetas.reduce((acc, r) => produce(acc, r as (d: unknown) => void), p);

function ejercicio() {
  let p = crearPizarraVacia("f7");
  const j = crearElemento(p, PRESETS_JUGADORES[0]!, { x: 10, y: 10 });
  p = aplicar(p, anadirElemento(j));
  p = aplicar(p, anadirPaso(p, 0).receta);
  p = aplicar(p, moverEnPaso(j.id, { x: 30, y: 10, rotacion: 90 }, 1));
  const f1 = crearFlecha("desmarque", { x: 10, y: 10 }, { x: 30, y: 10 }, "#fff", p.pasos[0]!.id);
  const f2 = crearFlecha("pase", { x: 30, y: 10 }, { x: 40, y: 20 }, "#fff", p.pasos[1]!.id);
  p = aplicar(p, anadirFlecha(f1), anadirFlecha(f2));
  return { p, id: j.id, f1, f2 };
}

describe("línea de tiempo", () => {
  it("espera inicial, transición y espera final", () => {
    const { p } = ejercicio();
    const t = lineaDeTiempo(p);
    expect(t.map((x) => x.tipo)).toEqual(["espera", "transicion", "espera"]);
    expect(duracionTotal(p)).toBeCloseTo(TIEMPOS.esperaInicial + 1.5 + TIEMPOS.esperaFinal);
    expect(inicioDePaso(p, 1)).toBeCloseTo(TIEMPOS.esperaInicial + 1.5);
  });

  it("un ejercicio sin pasos extra es una imagen fija", () => {
    const p = crearPizarraVacia();
    expect(lineaDeTiempo(p)).toHaveLength(1);
  });
});

describe("estado animado", () => {
  it("al principio está en el paso 1 con sus flechas", () => {
    const { p, id, f1 } = ejercicio();
    const e = estadoAnimado(p, 0.5);
    expect(e.posiciones.get(id)).toMatchObject({ x: 10, y: 10 });
    expect(e.flechas.map((x) => x.f.id)).toEqual([f1.id]);
  });

  it("a mitad de la transición el jugador está a mitad de camino", () => {
    const { p, id } = ejercicio();
    const e = estadoAnimado(p, TIEMPOS.esperaInicial + 0.75);
    expect(e.posiciones.get(id)!.x).toBeCloseTo(20, 6);
    expect(e.posiciones.get(id)!.rotacion).toBeCloseTo(45, 6);
  });

  it("las flechas del paso 1 se desvanecen y aparecen las del paso 2", () => {
    const { p, f1, f2 } = ejercicio();
    const pronto = estadoAnimado(p, TIEMPOS.esperaInicial + 0.3);
    expect(pronto.flechas.find((x) => x.f.id === f1.id)!.alfa).toBeGreaterThan(0);
    expect(pronto.flechas.find((x) => x.f.id === f2.id)).toBeUndefined();
    const final = estadoAnimado(p, duracionTotal(p) - 0.1);
    expect(final.flechas.map((x) => x.f.id)).toEqual([f2.id]);
  });

  it("al final está en el último paso", () => {
    const { p, id } = ejercicio();
    expect(estadoAnimado(p, 999).posiciones.get(id)).toMatchObject({ x: 30, y: 10, rotacion: 90 });
  });

  it("estadoDePaso coincide con el final de la animación de ese paso", () => {
    const { p, id } = ejercicio();
    expect(estadoDePaso(p, 1).posiciones.get(id)).toEqual(estadoAnimado(p, 999).posiciones.get(id));
  });
});

describe("utilidades", () => {
  it("suavizar empieza y acaba despacio", () => {
    expect(suavizar(0)).toBe(0);
    expect(suavizar(1)).toBe(1);
    expect(suavizar(0.5)).toBeCloseTo(0.5);
    expect(suavizar(0.1)).toBeLessThan(0.1);
  });

  it("los ángulos giran por el camino más corto", () => {
    expect(lerpAngulo(350, 10, 0.5)).toBeCloseTo(360);
    expect(lerpAngulo(10, 350, 0.5)).toBeCloseTo(0);
  });
});
