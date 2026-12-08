import { produce } from "immer";
import { describe, expect, it } from "vitest";
import { estadoAnimado, estadoDePaso, TIEMPOS } from "../engine/animacion";
import { normalizarPizarra } from "./normalizar";
import {
  actualizarZona,
  anadirDibujo,
  anadirPaso,
  anadirZona,
  borrar,
  borrarPaso,
  buscarObjeto,
  cambiarCampo,
  cambiarColor,
  crearDibujo,
  crearZona,
  desplazar,
  duplicar,
  estaVacia,
  vaciar,
  type Receta,
} from "./operaciones";
import { crearCampo, crearPizarraVacia, type Pizarra } from "./pizarra";

const aplicar = (p: Pizarra, ...recetas: Receta[]): Pizarra =>
  recetas.reduce((acc, r) => produce(acc, r as (d: unknown) => void), p);

describe("zonas", () => {
  it("arrastrar de esquina a esquina crea un rectángulo discontinuo con relleno", () => {
    const z = crearZona("rect", { x: 10, y: 10 }, { x: 30, y: 20 }, 1);
    expect(z).toMatchObject({
      forma: "rect",
      x: 20,
      y: 15,
      ancho: 20,
      alto: 10,
      discontinua: true,
      relleno: true,
    });
  });

  it("un toque crea una zona de tamaño estándar centrada en el toque", () => {
    const z = crearZona("elipse", { x: 30, y: 20 }, { x: 30.2, y: 20.1 }, 0.75);
    expect(z.x).toBe(30);
    expect(z.y).toBe(20);
    expect(z.ancho).toBeCloseTo(9);
    expect(z.alto).toBeCloseTo(9);
  });

  it("se añaden, se editan, se mueven, se duplican y se borran", () => {
    let p = crearPizarraVacia("f7");
    const z = crearZona("rect", { x: 0, y: 0 }, { x: 10, y: 10 }, 1);
    p = aplicar(
      p,
      anadirZona(z),
      actualizarZona(z.id, { discontinua: false }),
      cambiarColor(z.id, "#facc15"),
    );
    expect(buscarObjeto(p, z.id)).toMatchObject({
      clase: "zona",
      obj: { discontinua: false, color: "#facc15" },
    });
    p = aplicar(p, desplazar([z.id], { x: 2, y: 1 }));
    expect(p.zonas[0]).toMatchObject({ x: 7, y: 6 });
    const { receta, nuevos } = duplicar(p, [z.id], { x: 1, y: 1 });
    p = aplicar(p, receta);
    expect(p.zonas).toHaveLength(2);
    p = aplicar(p, borrar([z.id, nuevos[0]!]));
    expect(estaVacia(p)).toBe(true);
  });

  it("al cambiar de campo la zona se reescala en proporción", () => {
    let p = crearPizarraVacia("f11");
    p = aplicar(p, anadirZona(crearZona("rect", { x: 0, y: 0 }, { x: 21, y: 17 }, 1)));
    p = aplicar(p, cambiarCampo(crearCampo("f7")));
    expect(p.zonas[0]!.ancho).toBeCloseTo(12);
    expect(p.zonas[0]!.alto).toBeCloseTo(10);
  });

  it("vaciar las quita", () => {
    let p = crearPizarraVacia();
    p = aplicar(p, anadirZona(crearZona("rect", { x: 0, y: 0 }, { x: 10, y: 10 }, 1)), vaciar);
    expect(p.zonas).toHaveLength(0);
  });

  it("una zona sin paso se ve en todos; con paso, solo en el suyo (y se borra con él)", () => {
    let p = crearPizarraVacia();
    p = aplicar(p, anadirPaso(p, 0).receta);
    const global = crearZona("rect", { x: 0, y: 0 }, { x: 10, y: 10 }, 1);
    const delPaso2 = {
      ...crearZona("elipse", { x: 20, y: 20 }, { x: 30, y: 30 }, 1),
      paso: p.pasos[1]!.id,
    };
    p = aplicar(p, anadirZona(global), anadirZona(delPaso2));
    expect(estadoDePaso(p, 0).zonas.map((x) => x.z.id)).toEqual([global.id]);
    expect(estadoDePaso(p, 1).zonas).toHaveLength(2);
    expect(estadoAnimado(p, 0.5, TIEMPOS).zonas).toHaveLength(1);
    p = aplicar(p, borrarPaso(1));
    expect(p.zonas.map((z) => z.id)).toEqual([global.id]);
  });

  it("los documentos sin zonas (anteriores) se abren con la lista vacía", () => {
    const p = crearPizarraVacia();
    const { zonas: _, ...sinZonas } = p;
    void _;
    expect(normalizarPizarra(JSON.parse(JSON.stringify(sinZonas)))?.zonas).toEqual([]);
  });

  it("normalizar limita medidas absurdas y conserva el estilo", () => {
    const p = normalizarPizarra({
      ...crearPizarraVacia(),
      zonas: [
        {
          id: "z",
          forma: "elipse",
          x: 1,
          y: 2,
          ancho: -5,
          alto: 9999,
          color: "#ffffff",
          discontinua: false,
          relleno: false,
        },
      ],
    })!;
    expect(p.zonas[0]).toMatchObject({
      forma: "elipse",
      ancho: 0.5,
      alto: 200,
      discontinua: false,
      relleno: false,
    });
  });
});

describe("dibujos a mano alzada", () => {
  it("se mueven, se reescalan con el campo, se duplican y se borran", () => {
    let p = crearPizarraVacia("f11");
    const d = crearDibujo([
      { x: 10, y: 10 },
      { x: 21, y: 17 },
    ]);
    p = aplicar(p, anadirDibujo(d), desplazar([d.id], { x: 1, y: 1 }));
    expect(p.dibujos[0]!.puntos[0]).toEqual({ x: 11, y: 11 });
    p = aplicar(p, cambiarCampo(crearCampo("f7")));
    expect(p.dibujos[0]!.puntos[1]!.x).toBeCloseTo((22 * 60) / 105);
    const { receta, nuevos } = duplicar(p, [d.id], { x: 2, y: 0 });
    p = aplicar(p, receta);
    expect(p.dibujos).toHaveLength(2);
    p = aplicar(p, borrar([d.id, ...nuevos]));
    expect(estaVacia(p)).toBe(true);
  });

  it("normalizar descarta trazos de un solo punto", () => {
    const p = normalizarPizarra({
      ...crearPizarraVacia(),
      dibujos: [
        { id: "a", puntos: [{ x: 1, y: 1 }], color: "#ffffff" },
        {
          id: "b",
          puntos: [
            { x: 1, y: 1 },
            { x: 2, y: 2 },
          ],
          color: "#ffffff",
          grosor: 9,
        },
      ],
    })!;
    expect(p.dibujos.map((d) => d.id)).toEqual(["b"]);
    expect(p.dibujos[0]!.grosor).toBe(4);
  });
});
