import { describe, expect, it } from "vitest";
import { crearPaso } from "../model/pizarra";
import {
  avanzar,
  irA,
  PRIMERA,
  retroceder,
  todoSeguidoEnPantalla,
  type Pantallas,
} from "./diapositivas";
import { actualizar } from "./presentacion";

const tresPasos = { pasos: [crearPaso(1.5), crearPaso(1.5), crearPaso(1.5)] };
const unPaso = { pasos: [crearPaso(1.5)] };
// Portada, ficha 1, campo 1 (3 pasos), ficha 2, campo 2 (1 paso).
const sesion: Pantallas = [null, null, tresPasos, null, unPaso];

/** Avanza y deja terminar el movimiento. */
const paso = (e: ReturnType<typeof avanzar>) => {
  const s = avanzar(sesion, e, 0, 1);
  const d = sesion[s.i];
  return d ? { ...s, campo: actualizar(d, s.campo, 1e9) } : s;
};

describe("presentar una sesión (varias pantallas)", () => {
  it("recorre portada → ficha → pasos del campo → ficha siguiente → campo y se para al final", () => {
    const vistos: string[] = [];
    let e = PRIMERA;
    for (let n = 0; n < 8; n++) {
      vistos.push(`${e.i}:${e.campo.paso}`);
      e = paso(e);
    }
    expect(vistos).toEqual(["0:0", "1:0", "2:0", "2:1", "2:2", "3:0", "4:0", "4:0"]);
  });

  it("volver hace el camino al revés: de una ficha al último paso del ejercicio anterior", () => {
    let e = irA(sesion, 3);
    e = retroceder(sesion, e, 0);
    expect(e).toEqual({ i: 2, campo: { paso: 2, movimiento: null } });
    e = retroceder(sesion, e, 0);
    expect(e).toEqual({ i: 2, campo: { paso: 1, movimiento: null } });
    e = retroceder(sesion, retroceder(sesion, e, 0), 0);
    expect(e.i).toBe(1);
    expect(retroceder(sesion, PRIMERA, 0)).toEqual(PRIMERA);
  });

  it("avanzar a mitad de un movimiento lo termina sin cambiar de pantalla", () => {
    const e = avanzar(sesion, irA(sesion, 2), 0, 1);
    expect(e.campo.movimiento).not.toBeNull();
    const terminado = avanzar(sesion, e, 100, 1);
    expect(terminado).toEqual({ i: 2, campo: { paso: 1, movimiento: null } });
  });

  it("un ejercicio suelto se comporta como antes; «todo seguido» solo actúa en un campo", () => {
    const suelto: Pantallas = [tresPasos];
    let e = PRIMERA;
    for (let n = 0; n < 5; n++) {
      e = avanzar(suelto, e, 0, 1);
      e = { ...e, campo: actualizar(tresPasos, e.campo, 1e9) };
    }
    expect(e).toEqual({ i: 0, campo: { paso: 2, movimiento: null } });
    expect(todoSeguidoEnPantalla(sesion, PRIMERA, 0, 1)).toBe(PRIMERA);
    expect(todoSeguidoEnPantalla(sesion, irA(sesion, 2), 0, 1).campo.movimiento).not.toBeNull();
    expect(irA(sesion, 99).i).toBe(4);
  });
});
