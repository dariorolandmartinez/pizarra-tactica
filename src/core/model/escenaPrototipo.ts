import type { Vec2 } from "../geometry/vec";
import { ID_BALON, type Equipo, type Ficha, type Posiciones } from "./prototipo";

type Plantilla = ReadonlyArray<readonly [dorsal: number, a: Vec2, b: Vec2]>;

/**
 * Datos de ejemplo para el prototipo. El local (ataca hacia la derecha) inicia en 1-4-3-3
 * y abre el balón al lateral derecho; el visitante (1-4-4-2) salta a presionar.
 */
const LOCAL: Plantilla = [
  [1, { x: 5, y: 34 }, { x: 8, y: 38 }],
  [2, { x: 22, y: 60 }, { x: 30, y: 62 }],
  [4, { x: 16, y: 44 }, { x: 18, y: 47 }],
  [5, { x: 16, y: 24 }, { x: 18, y: 22 }],
  [3, { x: 22, y: 8 }, { x: 28, y: 10 }],
  [6, { x: 30, y: 34 }, { x: 33, y: 41 }],
  [8, { x: 38, y: 46 }, { x: 43, y: 53 }],
  [10, { x: 38, y: 22 }, { x: 41, y: 29 }],
  [7, { x: 50, y: 62 }, { x: 56, y: 63 }],
  [11, { x: 50, y: 6 }, { x: 60, y: 12 }],
  [9, { x: 54, y: 34 }, { x: 60, y: 40 }],
];

const VISITANTE: Plantilla = [
  [1, { x: 100, y: 34 }, { x: 99, y: 38 }],
  [2, { x: 80, y: 10 }, { x: 74, y: 22 }],
  [4, { x: 84, y: 26 }, { x: 76, y: 34 }],
  [5, { x: 84, y: 42 }, { x: 73, y: 47 }],
  [3, { x: 80, y: 58 }, { x: 60, y: 61 }],
  [7, { x: 66, y: 8 }, { x: 56, y: 22 }],
  [8, { x: 68, y: 28 }, { x: 52, y: 36 }],
  [6, { x: 68, y: 40 }, { x: 47, y: 50 }],
  [11, { x: 66, y: 60 }, { x: 36, y: 58 }],
  [9, { x: 52, y: 28 }, { x: 30, y: 44 }],
  [10, { x: 52, y: 40 }, { x: 22, y: 36 }],
];

const BALON_A: Vec2 = { x: 18, y: 26 };
const BALON_B: Vec2 = { x: 31.5, y: 61 };

function idJugador(equipo: Equipo, dorsal: number): string {
  return `${equipo}-${dorsal}`;
}

export function crearFichasPrototipo(): Ficha[] {
  const fichas: Ficha[] = [];
  for (const [equipo, plantilla] of [
    ["local", LOCAL],
    ["visitante", VISITANTE],
  ] as const) {
    for (const [dorsal] of plantilla) {
      fichas.push({
        id: idJugador(equipo, dorsal),
        tipo: "jugador",
        equipo,
        dorsal,
        portero: dorsal === 1,
      });
    }
  }
  fichas.push({ id: ID_BALON, tipo: "balon" });
  return fichas;
}

function posiciones(cual: "a" | "b"): Posiciones {
  const out: Record<string, Vec2> = {};
  for (const [equipo, plantilla] of [
    ["local", LOCAL],
    ["visitante", VISITANTE],
  ] as const) {
    for (const [dorsal, a, b] of plantilla) {
      out[idJugador(equipo, dorsal)] = cual === "a" ? a : b;
    }
  }
  out[ID_BALON] = cual === "a" ? BALON_A : BALON_B;
  return out;
}

export function posicionesEjemploA(): Posiciones {
  return posiciones("a");
}

export function posicionesEjemploB(): Posiciones {
  return posiciones("b");
}
