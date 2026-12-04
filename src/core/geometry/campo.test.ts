import { describe, expect, it } from "vitest";
import {
  CAMPO_F11,
  camaraAjustada,
  limitarAlCampo,
  lineasDelCampo,
  metrosAPantalla,
  pantallaAMetros,
} from "./campo";

describe("lineasDelCampo", () => {
  const prims = lineasDelCampo(CAMPO_F11);

  it("incluye el rectángulo exterior con las dimensiones del campo", () => {
    expect(prims[0]).toEqual({ tipo: "rect", x: 0, y: 0, ancho: 105, alto: 68 });
  });

  it("tiene 2 áreas grandes, 2 pequeñas, 2 porterías y 4 córners", () => {
    expect(prims.filter((p) => p.tipo === "rect")).toHaveLength(5);
    expect(prims.filter((p) => p.tipo === "porteria")).toHaveLength(2);
    expect(prims.filter((p) => p.tipo === "arco")).toHaveLength(6);
  });

  it("el arco del penalti corta exactamente la línea del área grande", () => {
    const arco = prims.find((p) => p.tipo === "arco" && p.cx === 11);
    expect(arco).toBeDefined();
    if (arco?.tipo !== "arco") return;
    const xCorte = arco.cx + arco.r * Math.cos(arco.hasta);
    expect(xCorte).toBeCloseTo(16.5, 6);
  });

  it("las porterías quedan fuera del terreno de juego", () => {
    const porterias = prims.filter((p) => p.tipo === "porteria");
    expect(porterias.map((p) => (p.tipo === "porteria" ? p.x : NaN))).toEqual([-2, 105]);
  });
});

describe("cámara", () => {
  it("encaja el campo con su borde y lo centra", () => {
    const c = camaraAjustada(1130, 780, CAMPO_F11, 2.5);
    expect(c.escala).toBeCloseTo(1130 / 110, 6);
    expect(c.x).toBeCloseTo((1130 - 105 * c.escala) / 2, 6);
    expect(c.y).toBeCloseTo((780 - 68 * c.escala) / 2, 6);
  });

  it("respeta las zonas reservadas para la interfaz", () => {
    const c = camaraAjustada(1000, 800, CAMPO_F11, 0, {
      arriba: 0,
      abajo: 100,
      izquierda: 0,
      derecha: 0,
    });
    expect(c.y + 68 * c.escala).toBeLessThanOrEqual(700 + 1e-9);
  });

  it("metros → píxeles → metros es la identidad", () => {
    const c = camaraAjustada(1280, 800, CAMPO_F11, 3);
    const p = { x: 33.3, y: 12.7 };
    const vuelta = pantallaAMetros(c, metrosAPantalla(c, p));
    expect(vuelta.x).toBeCloseTo(p.x, 9);
    expect(vuelta.y).toBeCloseTo(p.y, 9);
  });

  it("limitarAlCampo no deja salir fichas más allá del borde", () => {
    expect(limitarAlCampo({ x: -10, y: 80 }, CAMPO_F11, 2)).toEqual({ x: -2, y: 70 });
    expect(limitarAlCampo({ x: 50, y: 30 }, CAMPO_F11, 2)).toEqual({ x: 50, y: 30 });
  });
});
