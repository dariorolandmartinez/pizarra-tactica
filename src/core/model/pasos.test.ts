import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { PRESETS_JUGADORES } from "./elementos";
import { normalizarPizarra } from "./normalizar";
import {
  anadirElemento,
  anadirFlecha,
  anadirPaso,
  borrar,
  borrarPaso,
  cambiarCampo,
  crearElemento,
  crearFlecha,
  desplazar,
  duplicar,
  moverEnPaso,
  posicionEnPaso,
  vaciar,
  visibleEnPaso,
  type Receta,
} from "./operaciones";
import { crearCampo, crearPizarraVacia, type Pizarra } from "./pizarra";

const aplicar = (p: Pizarra, ...recetas: Receta[]): Pizarra =>
  recetas.reduce((acc, r) => produce(acc, r as (d: unknown) => void), p);

const azul = PRESETS_JUGADORES[0]!;

function conJugador(): { p: Pizarra; id: string } {
  let p = crearPizarraVacia("f7");
  const j = crearElemento(p, azul, { x: 10, y: 20 });
  p = aplicar(p, anadirElemento(j));
  return { p, id: j.id };
}

function conPasos(n: number): { p: Pizarra; id: string } {
  const inicial = conJugador();
  const id = inicial.id;
  let p = inicial.p;
  for (let i = 1; i < n; i++) p = aplicar(p, anadirPaso(p, p.pasos.length - 1).receta);
  return { p, id };
}

describe("pasos de la animación", () => {
  it("un ejercicio nuevo es de fútbol 7 con un paso", () => {
    const p = crearPizarraVacia();
    expect(p.campo.tipo).toBe("f7");
    expect(p.pasos).toHaveLength(1);
    expect(p.tipo).toBe("entrenamiento");
  });

  it("añadir un paso lo deja igual que el anterior", () => {
    const { p, id } = conPasos(2);
    expect(p.pasos).toHaveLength(2);
    const e = p.elementos.find((x) => x.id === id)!;
    expect(posicionEnPaso(p, e, 1)).toEqual({ x: 10, y: 20, rotacion: 0 });
  });

  it("mover en el paso 2 no cambia el paso 1, y el paso 3 hereda el 2", () => {
    const inicial = conPasos(3);
    const id = inicial.id;
    let p = inicial.p;
    p = aplicar(p, moverEnPaso(id, { x: 30, y: 25 }, 1));
    const e = p.elementos.find((x) => x.id === id)!;
    expect(posicionEnPaso(p, e, 0)).toMatchObject({ x: 10, y: 20 });
    expect(posicionEnPaso(p, e, 1)).toMatchObject({ x: 30, y: 25 });
    expect(posicionEnPaso(p, e, 2)).toMatchObject({ x: 30, y: 25 });
  });

  it("mover en el paso 1 cambia la base, y los pasos sin movimiento la siguen", () => {
    const inicial = conPasos(2);
    const id = inicial.id;
    let p = inicial.p;
    p = aplicar(p, moverEnPaso(id, { x: 5, y: 5 }, 0));
    const e = p.elementos.find((x) => x.id === id)!;
    expect(posicionEnPaso(p, e, 1)).toMatchObject({ x: 5, y: 5 });
  });

  it("el giro (perfil) también se guarda por paso", () => {
    const inicial = conPasos(2);
    const id = inicial.id;
    let p = inicial.p;
    p = aplicar(p, moverEnPaso(id, { x: 10, y: 20, rotacion: 90 }, 1));
    const e = p.elementos.find((x) => x.id === id)!;
    expect(posicionEnPaso(p, e, 0).rotacion).toBe(0);
    expect(posicionEnPaso(p, e, 1).rotacion).toBe(90);
  });

  it("desplazar con el teclado en un paso mueve solo ese paso", () => {
    const inicial = conPasos(2);
    const id = inicial.id;
    let p = inicial.p;
    p = aplicar(p, desplazar([id], { x: 1, y: 0 }, 1));
    const e = p.elementos.find((x) => x.id === id)!;
    expect(posicionEnPaso(p, e, 0)).toMatchObject({ x: 10 });
    expect(posicionEnPaso(p, e, 1)).toMatchObject({ x: 11 });
  });

  it("borrar un paso intermedio quita sus movimientos y sus flechas", () => {
    const inicial = conPasos(3);
    const id = inicial.id;
    let p = inicial.p;
    const f = crearFlecha("pase", { x: 0, y: 0 }, { x: 5, y: 5 }, "#ffffff", p.pasos[1]!.id);
    p = aplicar(p, moverEnPaso(id, { x: 30, y: 25 }, 1), anadirFlecha(f), borrarPaso(1));
    expect(p.pasos).toHaveLength(2);
    expect(p.flechas).toHaveLength(0);
    const e = p.elementos.find((x) => x.id === id)!;
    expect(posicionEnPaso(p, e, 1)).toMatchObject({ x: 10, y: 20 });
  });

  it("borrar el primer paso convierte el segundo en la base", () => {
    const inicial = conPasos(2);
    const id = inicial.id;
    let p = inicial.p;
    p = aplicar(p, moverEnPaso(id, { x: 30, y: 25 }, 1), borrarPaso(0));
    expect(p.pasos).toHaveLength(1);
    expect(p.pasos[0]!.posiciones).toEqual({});
    expect(p.elementos[0]).toMatchObject({ x: 30, y: 25 });
  });

  it("nunca se queda sin pasos", () => {
    const { p } = conJugador();
    expect(aplicar(p, borrarPaso(0)).pasos).toHaveLength(1);
  });

  it("borrar un elemento limpia sus movimientos en todos los pasos", () => {
    const inicial = conPasos(2);
    const id = inicial.id;
    let p = inicial.p;
    p = aplicar(p, moverEnPaso(id, { x: 30, y: 25 }, 1), borrar([id]));
    expect(p.pasos[1]!.posiciones).toEqual({});
  });

  it("duplicar en un paso copia la posición de ese paso", () => {
    const inicial = conPasos(2);
    const id = inicial.id;
    let p = inicial.p;
    p = aplicar(p, moverEnPaso(id, { x: 30, y: 25 }, 1));
    const { receta, nuevos } = duplicar(p, [id], { x: 1, y: 1 }, 1);
    p = aplicar(p, receta);
    expect(p.elementos.find((e) => e.id === nuevos[0])).toMatchObject({ x: 31, y: 26 });
  });

  it("cambiar de campo reescala también los movimientos de los pasos", () => {
    let p = crearPizarraVacia("f11");
    const j = crearElemento(p, azul, { x: 10, y: 10 });
    p = aplicar(p, anadirElemento(j), anadirPaso(p, 0).receta);
    p = aplicar(p, moverEnPaso(j.id, { x: 52.5, y: 34 }, 1), cambiarCampo(crearCampo("f7")));
    expect(p.pasos[1]!.posiciones[j.id]).toMatchObject({ x: 30, y: 20 });
  });

  it("vaciar deja un solo paso", () => {
    const { p } = conPasos(3);
    expect(aplicar(p, vaciar).pasos).toHaveLength(1);
  });

  it("las flechas de un paso solo se ven en ese paso; las globales en todos", () => {
    const { p } = conPasos(2);
    const delPaso2 = crearFlecha("pase", { x: 0, y: 0 }, { x: 1, y: 1 }, "#fff", p.pasos[1]!.id);
    const global = crearFlecha("linea", { x: 0, y: 0 }, { x: 1, y: 1 });
    expect(visibleEnPaso(delPaso2, p, 0)).toBe(false);
    expect(visibleEnPaso(delPaso2, p, 1)).toBe(true);
    expect(visibleEnPaso(global, p, 0)).toBe(true);
  });
});

describe("migración desde la versión 1", () => {
  it("una pizarra de la Fase 1 se abre con un paso, tipo y descripción", () => {
    const v1 = {
      schemaVersion: 1,
      id: "vieja",
      nombre: "Pizarra",
      campo: { tipo: "f11", largo: 105, ancho: 68 },
      vista: "completo",
      orientacion: "auto",
      elementos: [
        {
          id: "a",
          tipo: "jugador",
          x: 1,
          y: 2,
          rotacion: 0,
          escala: 1,
          color: "#1d4ed8",
          dorsal: "1",
        },
      ],
      flechas: [],
      textos: [],
    };
    const p = normalizarPizarra(v1)!;
    expect(p.schemaVersion).toBe(2);
    expect(p.pasos).toHaveLength(1);
    expect(p.tipo).toBe("entrenamiento");
    expect(p.descripcion).toBe("");
    expect(p.elementos).toHaveLength(1);
  });

  it("descarta movimientos de elementos que no existen y flechas de pasos borrados", () => {
    const { p, id } = conPasos(2);
    const datos = JSON.parse(JSON.stringify(p));
    datos.pasos[1].posiciones = { [id]: { x: 3, y: 4 }, fantasma: { x: 1, y: 1 } };
    datos.flechas = [
      {
        id: "f",
        tipo: "pase",
        desde: { x: 0, y: 0 },
        hasta: { x: 1, y: 1 },
        color: "#ffffff",
        paso: "no-existe",
      },
    ];
    const n = normalizarPizarra(datos)!;
    expect(Object.keys(n.pasos[1]!.posiciones)).toEqual([id]);
    expect(n.flechas[0]!.paso).toBeUndefined();
  });
});
