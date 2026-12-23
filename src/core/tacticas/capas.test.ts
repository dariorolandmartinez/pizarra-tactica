import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { estadoDePaso } from "../engine/animacion";
import { normalizarPizarra } from "../model/normalizar";
import { alternarCapa, type Receta } from "../model/operaciones";
import { crearCampo, crearPizarraVacia, type Elemento, type Pizarra } from "../model/pizarra";
import {
  bloqueDe,
  calcularCapas,
  carriles,
  envolvente,
  equipos,
  espacios,
  lineasUltimoDefensor,
  porteriaQueDefiende,
  type JugadorEnCampo,
} from "./capas";

const aplicar = (p: Pizarra, ...r: Receta[]) =>
  r.reduce((acc, f) => produce(acc, f as (d: unknown) => void), p);
const j = (id: string, color: string, x: number, y: number): JugadorEnCampo => ({
  id,
  color,
  x,
  y,
});
const AZUL = "#1d4ed8";
const ROJO = "#dc2626";

describe("capas tácticas", () => {
  it("un equipo es un color con 3 jugadores o más", () => {
    const lista = equipos([
      j("a", AZUL, 10, 10),
      j("b", AZUL, 20, 10),
      j("c", AZUL, 15, 20),
      j("p", "#16a34a", 2, 20), // portero suelto
      j("r", ROJO, 30, 10),
      j("s", ROJO, 30, 20),
    ]);
    expect(lista.map((e) => e.color)).toEqual([AZUL]);
  });

  it("bloque: envolvente con su ancho y largo; alineados no forman bloque", () => {
    expect(
      envolvente([
        { x: 0, y: 0 },
        { x: 1, y: 1 },
        { x: 2, y: 2 },
      ]),
    ).toEqual([]);
    const b = bloqueDe({
      color: AZUL,
      jugadores: [
        j("a", AZUL, 10, 5),
        j("b", AZUL, 30, 5),
        j("c", AZUL, 20, 35),
        j("d", AZUL, 20, 20),
      ],
    })!;
    expect(b.contorno).toHaveLength(3); // el del medio queda dentro
    expect(b.ancho).toBe(30);
    expect(b.largo).toBe(20);
  });

  it("último defensor: cada equipo defiende la portería que tiene más cerca de su lado", () => {
    // Salida de balón: los azules junto a la portería de x = 60, los rojos presionando delante.
    const azules = {
      color: AZUL,
      jugadores: [j("1", AZUL, 55, 20), j("2", AZUL, 48, 10), j("3", AZUL, 40, 30)],
    };
    const rojos = {
      color: ROJO,
      jugadores: [j("4", ROJO, 50, 20), j("5", ROJO, 42, 12), j("6", ROJO, 30, 28)],
    };
    expect([...porteriaQueDefiende([azules, rojos], 60)]).toEqual([
      [AZUL, 60],
      [ROJO, 0],
    ]);
    expect(lineasUltimoDefensor([azules, rojos], 60)).toEqual([
      { color: AZUL, x: 55, defiende: 60 },
      { color: ROJO, x: 30, defiende: 0 },
    ]);
  });

  it("carriles por las áreas (F11 y F7) y cinco iguales en un espacio libre", () => {
    const f11 = carriles({ campo: crearCampo("f11") });
    expect(f11[0]).toBeCloseTo((68 - 40.32) / 2);
    expect(f11[1]).toBeCloseTo((68 - 18.32) / 2);
    expect(f11[3]).toBeCloseTo(68 - (68 - 40.32) / 2);
    const libre = carriles({ campo: { tipo: "libre", largo: 40, ancho: 30 } });
    expect(libre).toEqual([6, 12, 18, 24]);
  });

  it("espacios: cada punto del campo pertenece al jugador más cercano y las celdas cubren el campo", () => {
    const js = [j("a", AZUL, 10, 10), j("b", ROJO, 30, 10), j("c", AZUL, 20, 30)];
    const celdas = espacios(js, { x0: 0, y0: 0, x1: 40, y1: 40 });
    expect(celdas).toHaveLength(3);
    const area = (pol: readonly { x: number; y: number }[]) =>
      Math.abs(
        pol.reduce((s, p, i) => {
          const q = pol[(i + 1) % pol.length]!;
          return s + p.x * q.y - q.x * p.y;
        }, 0),
      ) / 2;
    expect(celdas.reduce((s, c) => s + area(c.poligono), 0)).toBeCloseTo(1600);
    // La frontera entre a y b está en x = 20 (a la misma distancia de los dos).
    const a = celdas.find((c) => c.id === "a")!;
    expect(Math.max(...a.poligono.map((p) => p.x))).toBeLessThanOrEqual(20 + 1e-6);
  });

  it("se encienden y apagan, se guardan y los ejercicios antiguos no tienen ninguna", () => {
    let p = crearPizarraVacia("f7");
    const elementos: Elemento[] = [
      ["a", AZUL, 40, 10],
      ["b", AZUL, 45, 20],
      ["c", AZUL, 40, 30],
      ["d", ROJO, 30, 10],
      ["e", ROJO, 32, 20],
      ["f", ROJO, 30, 30],
    ].map(([id, color, x, y]) => ({
      id: id as string,
      tipo: "jugador",
      color: color as string,
      x: x as number,
      y: y as number,
      rotacion: 0,
      escala: 1,
    }));
    p = { ...p, elementos };
    expect(normalizarPizarra(JSON.parse(JSON.stringify(p)))!.capas).toBeUndefined();
    let nada = calcularCapas(p, estadoDePaso(p, 0).posiciones);
    expect(nada).toEqual({ bloques: [], lineas: [], carriles: [], celdas: [], puntos: [] });
    p = aplicar(
      p,
      alternarCapa("bloque"),
      alternarCapa("ultimoDefensor"),
      alternarCapa("espacios"),
    );
    expect(p.capas).toEqual({ bloque: true, ultimoDefensor: true, espacios: true });
    const leido = normalizarPizarra(
      JSON.parse(JSON.stringify({ ...p, capas: { ...p.capas, raro: true, carriles: "si" } })),
    )!;
    expect(leido.capas).toEqual({ bloque: true, ultimoDefensor: true, espacios: true });
    const c = calcularCapas(p, estadoDePaso(p, 0).posiciones);
    expect(c.bloques).toHaveLength(2);
    expect(c.lineas.map((l) => [l.color, l.x])).toEqual([
      [AZUL, 45],
      [ROJO, 30],
    ]);
    expect(c.celdas).toHaveLength(6);
    p = aplicar(
      p,
      alternarCapa("bloque"),
      alternarCapa("ultimoDefensor"),
      alternarCapa("espacios"),
    );
    expect(p.capas).toBeUndefined();
    // En un espacio libre no hay porterías: sin línea del último defensor.
    const libre = aplicar({ ...p, campo: crearCampo("libre") }, alternarCapa("ultimoDefensor"));
    nada = calcularCapas(libre, estadoDePaso(libre, 0).posiciones);
    expect(nada.lineas).toEqual([]);
  });
});
