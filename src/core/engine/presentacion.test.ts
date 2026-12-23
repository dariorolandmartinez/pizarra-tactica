import { describe, expect, it } from "vitest";
import { crearPizarraVacia, crearPaso, type Pizarra } from "../model/pizarra";
import { inicioDePaso, TIEMPOS } from "./animacion";
import {
  actualizar,
  anterior,
  conVelocidad,
  EMPEZAR,
  instante,
  pasoVisible,
  repetir,
  siguiente,
  siguienteVelocidad,
  todoSeguido,
} from "./presentacion";

/** Tres pasos de 1,5 s: transiciones 1–2,5 s y 3,3–4,8 s. */
const doc: Pizarra = {
  ...crearPizarraVacia("f7"),
  pasos: [crearPaso(1.5), crearPaso(1.5), crearPaso(1.5)],
};

describe("modo presentación", () => {
  it("empieza quieto en el paso 1", () => {
    expect(instante(doc, EMPEZAR, 0)).toBe(0);
    expect(pasoVisible(doc, EMPEZAR, 0)).toBe(0);
  });

  it("avanzar anima hasta el paso siguiente y se queda quieto", () => {
    let e = siguiente(doc, EMPEZAR, 1000, 1);
    expect(e.paso).toBe(1);
    expect(instante(doc, e, 1000)).toBeCloseTo(TIEMPOS.esperaInicial);
    expect(instante(doc, e, 1750)).toBeCloseTo(1.75);
    expect(pasoVisible(doc, e, 1750)).toBe(1);
    expect(actualizar(doc, e, 1750)).toBe(e);
    e = actualizar(doc, e, 2600);
    expect(e).toEqual({ paso: 1, movimiento: null });
    expect(instante(doc, e, 9999)).toBeCloseTo(inicioDePaso(doc, 1));
  });

  it("a velocidad lenta tarda el doble y cambiarla a mitad no da saltos", () => {
    let e = siguiente(doc, EMPEZAR, 0, 0.5);
    expect(instante(doc, e, 1500)).toBeCloseTo(1 + 0.75);
    e = conVelocidad(doc, e, 1500, 0.25);
    expect(instante(doc, e, 1500)).toBeCloseTo(1.75);
    expect(instante(doc, e, 2500)).toBeCloseTo(1.75 + 0.25);
    expect(siguienteVelocidad(1)).toBe(0.5);
    expect(siguienteVelocidad(0.25)).toBe(1);
  });

  it("avanzar a mitad de un movimiento lo termina; en el último paso no hace nada", () => {
    let e = siguiente(doc, EMPEZAR, 0, 1);
    e = siguiente(doc, e, 500, 1);
    expect(e).toEqual({ paso: 1, movimiento: null });
    e = actualizar(doc, siguiente(doc, e, 0, 1), 10_000);
    expect(e.paso).toBe(2);
    expect(siguiente(doc, e, 0, 1)).toBe(e);
  });

  it("volver salta al paso anterior sin animar; repetir vuelve a mover hasta el que se ve", () => {
    const quieto2 = { paso: 2, movimiento: null };
    expect(anterior(doc, quieto2, 0)).toEqual({ paso: 1, movimiento: null });
    expect(anterior(doc, EMPEZAR, 0)).toEqual(EMPEZAR);
    // A mitad del movimiento hacia el paso 2, volver deja el paso 1 (de donde salía).
    const yendo = siguiente(doc, { paso: 1, movimiento: null }, 0, 1);
    expect(anterior(doc, yendo, 500)).toEqual({ paso: 1, movimiento: null });
    const r = repetir(doc, quieto2, 100, 1);
    expect(r.paso).toBe(2);
    expect(instante(doc, r, 100)).toBeCloseTo(3.3);
    expect(repetir(doc, EMPEZAR, 0, 1)).toEqual(EMPEZAR);
  });

  it("todo seguido llega al último paso pasando por los demás (y desde el último, vuelve a empezar)", () => {
    const e = todoSeguido(doc, EMPEZAR, 0, 1);
    expect(e.paso).toBe(2);
    expect(instante(doc, e, 0)).toBeCloseTo(1);
    expect(pasoVisible(doc, e, 1000)).toBe(1);
    expect(pasoVisible(doc, e, 2000)).toBe(1); // esperando en el paso 2
    expect(pasoVisible(doc, e, 3000)).toBe(2);
    expect(actualizar(doc, e, 4000)).toEqual({ paso: 2, movimiento: null });
    const otraVez = todoSeguido(doc, { paso: 2, movimiento: null }, 0, 1);
    expect(instante(doc, otraVez, 0)).toBeCloseTo(1);
    expect(todoSeguido({ pasos: [crearPaso(1.5)] }, EMPEZAR, 0, 1)).toBe(EMPEZAR);
  });
});
