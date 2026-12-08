import { describe, expect, it } from "vitest";
import type { Anotacion } from "../geometry/anotaciones";
import {
  anotacionesEn,
  fijarAnotaciones,
  nombrePorDefecto,
  paradaDeFotograma,
  paradaCruzada,
  paradasDelTramo,
  textoDuracion,
  tramoValido,
} from "./clip";

const flecha = (id: string): Anotacion => ({
  id,
  tipo: "flecha",
  desde: { x: 0.1, y: 0.1 },
  hasta: { x: 0.5, y: 0.5 },
  color: "#facc15",
});

describe("clips", () => {
  it("los dibujos pertenecen al momento en que se hicieron", () => {
    let p = fijarAnotaciones([], 12.5, [flecha("a")]);
    p = fijarAnotaciones(p, 3, [flecha("b")]);
    expect(p.map((x) => x.t)).toEqual([3, 12.5]);
    expect(anotacionesEn(p, 12.52).map((a) => a.id)).toEqual(["a"]);
    expect(anotacionesEn(p, 13)).toEqual([]);
    // Añadir en el mismo momento sustituye esa parada; vaciarla la quita.
    p = fijarAnotaciones(p, 12.49, [flecha("a"), flecha("c")]);
    expect(p).toHaveLength(2);
    expect(anotacionesEn(p, 12.5)).toHaveLength(2);
    expect(fijarAnotaciones(p, 3, [])).toHaveLength(1);
  });

  it("al reproducir se para en la siguiente parada, no en la de partida", () => {
    const p = fijarAnotaciones(fijarAnotaciones([], 2, [flecha("a")]), 5, [flecha("b")]);
    expect(paradaCruzada(p, 2, 2.3)).toBeUndefined();
    expect(paradaCruzada(p, 4.8, 5.1)?.t).toBe(5);
    expect(paradaCruzada(p, 0, 1)).toBeUndefined();
  });

  it("tramo válido: ordena, recorta al vídeo y exige medio segundo", () => {
    expect(tramoValido(20, 10, 60)).toEqual({ inicio: 10, fin: 20 });
    expect(tramoValido(50, 80, 60)).toEqual({ inicio: 50, fin: 60 });
    expect(tramoValido(10, 10.2, 60)).toBeNull();
    expect(tramoValido(null, 10, 60)).toBeNull();
  });

  it("al guardar, las paradas del tramo pasan a contar desde el inicio del clip", () => {
    const p = fijarAnotaciones(fijarAnotaciones([], 5, [flecha("a")]), 14, [flecha("b")]);
    expect(paradasDelTramo(p, 10, 20).map((x) => x.t)).toEqual([4]);
  });

  it("al exportar, cada parada congela un solo fotograma", () => {
    const p = fijarAnotaciones(fijarAnotaciones([], 1, [flecha("a")]), 2.5, [flecha("b")]);
    const usadas = new Set<(typeof p)[number]>();
    expect(paradaDeFotograma(p, 0.9, 0.933, usadas)).toBeUndefined();
    const primera = paradaDeFotograma(p, 0.98, 1.013, usadas);
    expect(primera?.t).toBe(1);
    usadas.add(primera!);
    expect(paradaDeFotograma(p, 1.013, 1.046, usadas)).toBeUndefined();
    expect(paradaDeFotograma(p, 2.48, 2.513, usadas)?.t).toBe(2.5);
  });

  it("nombres y duraciones", () => {
    expect(nombrePorDefecto(754.2)).toBe("Clip 12:34");
    expect(textoDuracion(15.4)).toBe("0:15");
    expect(textoDuracion(62)).toBe("1:02");
  });
});
