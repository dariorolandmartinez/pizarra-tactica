import { produce } from "immer";
import { describe, expect, it } from "vitest";
import {
  curvaDesdeMedio,
  curvaPorDefecto,
  medioDeCarrera,
  puntoDeCarrera,
} from "../geometry/carrera";
import { PRESETS_JUGADORES } from "../model/elementos";
import { normalizarPizarra } from "../model/normalizar";
import {
  anadirElemento,
  anadirPaso,
  cambiarCampo,
  cambiarCarrera,
  crearElemento,
  moverEnPaso,
  type Receta,
} from "../model/operaciones";
import { crearCampo, crearPizarraVacia, type Pizarra } from "../model/pizarra";
import {
  duracionTotal,
  duracionTransicion,
  estadoAnimado,
  lineaDeTiempo,
  suavizar,
  TIEMPOS,
} from "./animacion";

const aplicar = (p: Pizarra, ...recetas: Receta[]): Pizarra =>
  recetas.reduce((acc, r) => produce(acc, r as (d: unknown) => void), p);

/** Dos jugadores que corren en el paso 2 (como un ejercicio guardado antes de la Fase E). */
function ejercicio() {
  let p = crearPizarraVacia("f7");
  const a = crearElemento(p, PRESETS_JUGADORES[0]!, { x: 10, y: 10 });
  const b = crearElemento(p, PRESETS_JUGADORES[1]!, { x: 10, y: 30 });
  p = aplicar(p, anadirElemento(a), anadirElemento(b));
  p = aplicar(p, anadirPaso(p, 0).receta);
  p = aplicar(p, moverEnPaso(a.id, { x: 30, y: 10 }, 1), moverEnPaso(b.id, { x: 30, y: 30 }, 1));
  return { p, a: a.id, b: b.id };
}

describe("carreras curvas, retardo y duración por jugador (Fase E)", () => {
  it("lo guardado antes se mueve exactamente igual: recto, a la vez y durante el paso", () => {
    const { p, a } = ejercicio();
    expect(duracionTotal(p)).toBeCloseTo(TIEMPOS.esperaInicial + 1.5 + TIEMPOS.esperaFinal);
    for (const u of [0, 0.1, 0.25, 0.5, 0.8, 1]) {
      const t = TIEMPOS.esperaInicial + u * 1.5;
      const pos = estadoAnimado(p, t).posiciones.get(a)!;
      expect(pos.x).toBeCloseTo(10 + 20 * suavizar(u), 6);
      expect(pos.y).toBeCloseTo(10, 6);
    }
  });

  it("la geometría de la curva: el asa está en medio y la sigue al mover los extremos", () => {
    const A = { x: 0, y: 0 };
    const B = { x: 20, y: 0 };
    const curva = curvaDesdeMedio(A, B, { x: 10, y: 5 });
    expect(curva).toEqual({ x: 0, y: 5 });
    expect(medioDeCarrera(A, B, curva)).toEqual({ x: 10, y: 5 });
    expect(puntoDeCarrera(A, B, curva, 0.5)).toEqual({ x: 10, y: 5 });
    expect(puntoDeCarrera(A, B, curva, 0)).toEqual(A);
    expect(puntoDeCarrera(A, B, curva, 1)).toEqual(B);
    // Si cambia la llegada, la curva va con ella.
    expect(medioDeCarrera(A, { x: 20, y: 10 }, curva)).toEqual({ x: 10, y: 10 });
    expect(Math.hypot(curvaPorDefecto(A, B).x, curvaPorDefecto(A, B).y)).toBeCloseTo(5);
  });

  it("carrera curva: a mitad de camino pasa por el asa y llega al mismo sitio", () => {
    const { p: p0, a } = ejercicio();
    const p = aplicar(p0, cambiarCarrera(a, 1, { curva: { x: 0, y: 6 } }));
    const tMedio = TIEMPOS.esperaInicial + 0.75; // suavizar(0,5) = 0,5
    const medio = estadoAnimado(p, tMedio).posiciones.get(a)!;
    expect(medio.x).toBeCloseTo(20);
    expect(medio.y).toBeCloseTo(16);
    const fin = estadoAnimado(p, TIEMPOS.esperaInicial + 1.5).posiciones.get(a)!;
    expect(fin.x).toBeCloseTo(30);
    expect(fin.y).toBeCloseTo(10);
    // Mover la llegada conserva la curva; «Enderezar» la quita.
    const movido = aplicar(p, moverEnPaso(a, { x: 32, y: 12 }, 1));
    expect(movido.pasos[1]!.posiciones[a]!.curva).toEqual({ x: 0, y: 6 });
    const recto = aplicar(p, cambiarCarrera(a, 1, { curva: null }));
    expect(recto.pasos[1]!.posiciones[a]!.curva).toBeUndefined();
  });

  it("retardo: espera quieto y el paso se alarga para que llegue", () => {
    const { p: p0, a, b } = ejercicio();
    const p = aplicar(p0, cambiarCarrera(b, 1, { retardo: 1 }));
    expect(duracionTransicion(p.pasos[1]!)).toBeCloseTo(2.5);
    expect(lineaDeTiempo(p)[1]).toMatchObject({ tipo: "transicion", fin: 1 + 2.5 });
    const t = TIEMPOS.esperaInicial + 0.9;
    expect(estadoAnimado(p, t).posiciones.get(b)!.x).toBeCloseTo(10); // aún no ha salido
    expect(estadoAnimado(p, t).posiciones.get(a)!.x).toBeGreaterThan(20); // el otro, sí
    // El primero ya ha llegado mientras el del retardo sigue corriendo.
    const t2 = TIEMPOS.esperaInicial + 1.8;
    expect(estadoAnimado(p, t2).posiciones.get(a)!.x).toBeCloseTo(30);
    expect(estadoAnimado(p, t2).posiciones.get(b)!.x).toBeLessThan(30);
    expect(estadoAnimado(p, TIEMPOS.esperaInicial + 2.5).posiciones.get(b)!.x).toBeCloseTo(30);
  });

  it("duración propia: uno llega antes y otro más tarde; null vuelve a la del paso", () => {
    const { p: p0, a, b } = ejercicio();
    let p = aplicar(
      p0,
      cambiarCarrera(a, 1, { duracion: 0.5 }),
      cambiarCarrera(b, 1, { duracion: 3 }),
    );
    expect(duracionTransicion(p.pasos[1]!)).toBeCloseTo(3);
    const t = TIEMPOS.esperaInicial + 0.5;
    expect(estadoAnimado(p, t).posiciones.get(a)!.x).toBeCloseTo(30);
    expect(estadoAnimado(p, t).posiciones.get(b)!.x).toBeLessThan(15);
    p = aplicar(
      p,
      cambiarCarrera(b, 1, { duracion: null }),
      cambiarCarrera(a, 1, { duracion: null }),
    );
    expect(p.pasos[1]!.posiciones[b]).toEqual({ x: 30, y: 30 });
    expect(duracionTransicion(p.pasos[1]!)).toBeCloseTo(1.5);
  });

  it("se guarda y se vuelve a leer; los datos raros se ignoran; al cambiar el campo la curva se escala", () => {
    const { p: p0, a, b } = ejercicio();
    const p = aplicar(
      p0,
      cambiarCarrera(a, 1, { curva: { x: 2, y: 4 }, retardo: 0.5, duracion: 2 }),
    );
    const leido = normalizarPizarra(JSON.parse(JSON.stringify(p)))!;
    expect(leido.pasos[1]!.posiciones[a]).toEqual({
      x: 30,
      y: 10,
      curva: { x: 2, y: 4 },
      retardo: 0.5,
      duracion: 2,
    });
    const raro = JSON.parse(JSON.stringify(p0));
    raro.pasos[1].posiciones[b] = { x: 30, y: 30, curva: "no", retardo: -3, duracion: "x" };
    expect(normalizarPizarra(raro)!.pasos[1]!.posiciones[b]).toEqual({ x: 30, y: 30 });
    const f11 = aplicar(p, cambiarCampo(crearCampo("f11")));
    const c = f11.pasos[1]!.posiciones[a]!.curva!;
    expect(c.x).toBeCloseTo(2 * (105 / p.campo.largo));
    expect(c.y).toBeCloseTo(4 * (68 / p.campo.ancho));
  });
});
