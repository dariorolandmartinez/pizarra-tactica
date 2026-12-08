import { describe, expect, it } from "vitest";
import { filtrarJugadas, interpretarBusqueda } from "../partidos/buscar";
import { crearEvento, type Evento } from "../partidos/partido";
import { resumenDeGrupo } from "../analista/grupo";
import { colorMedio, distanciaColor, esCesped, hexARgb, kMedias, rgbAHex, type RGB } from "./color";
import { aprenderEquipos, clasificarColor } from "./equipos";
import {
  ETIQUETA_CONDUCCION,
  ETIQUETA_ROBO_RAPIDO,
  jugadasDeTramos,
  poseedor,
  tramosDePosesion,
  type JugadorVisto,
  type Muestra,
} from "./posesion";

const azul: RGB = [30, 60, 200];
const rojo: RGB = [210, 30, 40];

describe("colores", () => {
  it("pasa de RGB a hex y vuelta (redondeando y recortando)", () => {
    expect(rgbAHex([220, 38, 38])).toBe("#dc2626");
    expect(rgbAHex([255.6, -3, 15.4])).toBe("#ff000f");
    expect(hexARgb(rgbAHex([1, 2, 3]))).toEqual([1, 2, 3]);
  });

  it("separa césped y camisetas", () => {
    expect(esCesped([50, 140, 50])).toBe(true);
    expect(esCesped(azul)).toBe(false);
    expect(colorMedio([azul, azul, [50, 140, 50], azul])).toEqual([30, 60, 200]);
    expect(
      colorMedio([
        [50, 140, 50],
        [55, 150, 52],
      ]),
    ).toBeNull();
    expect(hexARgb("#dc2626")).toEqual([220, 38, 38]);
    expect(distanciaColor(azul, rojo)).toBeGreaterThan(distanciaColor(azul, [40, 70, 190]));
  });

  it("k-medias agrupa dos equipos", () => {
    const colores: RGB[] = [
      ...Array.from({ length: 20 }, (_, i): RGB => [30 + i, 60, 200 - i]),
      ...Array.from({ length: 18 }, (_, i): RGB => [210 - i, 30 + i, 40]),
    ];
    const { tamanos } = kMedias(colores, 2);
    expect([...tamanos].sort((a, b) => a - b)).toEqual([18, 20]);
  });

  it("reconoce qué grupo es cada equipo y el portero por los colores elegidos", () => {
    const colores: RGB[] = [
      ...Array.from({ length: 40 }, (): RGB => [25, 55, 190]),
      ...Array.from({ length: 35 }, (): RGB => [200, 35, 45]),
      ...Array.from({ length: 6 }, (): RGB => [230, 220, 40]),
      ...Array.from({ length: 4 }, (): RGB => [20, 20, 20]),
    ];
    const m = aprenderEquipos(colores, {
      nosotros: "#dc2626",
      rival: "#1d4ed8",
      portero: "#facc15",
    });
    expect(clasificarColor([205, 30, 40], m)).toBe("nosotros");
    expect(clasificarColor([30, 60, 195], m)).toBe("rival");
    expect(clasificarColor([225, 215, 50], m)).toBe("portero");
  });
});

const j = (x: number, equipo: JugadorVisto["equipo"]): JugadorVisto => ({
  x,
  y: 0.5,
  ancho: 0.03,
  alto: 0.1,
  equipo,
});

/** Muestras cada 0,25 s: el balón lo tiene `lado` y se mueve con su poseedor. */
function partidoSimulado(): Muestra[] {
  const ms: Muestra[] = [];
  const add = (desde: number, hasta: number, quien: JugadorVisto["equipo"], mover = false) => {
    for (let t = desde; t < hasta; t += 0.25) {
      const x = mover ? 0.2 + (t - desde) * 0.05 : 0.5;
      const poseedorJ = j(x, quien);
      const otros = [j(0.9, "nosotros"), j(0.1, "rival")];
      ms.push({ t, jugadores: [poseedorJ, ...otros], balon: { x, y: 0.55 + 0.04 } });
    }
  };
  add(0, 4, "portero", true); // salida desde nuestro portero conduciendo
  add(4, 10, "nosotros", true);
  add(10, 12, "rival"); // la pierden en 2 s: robo rápido
  add(12, 20, "nosotros");
  add(20, 25, "rival");
  return ms;
}

describe("posesión desde el vídeo", () => {
  it("el poseedor es el jugador más cercano al balón", () => {
    const m: Muestra = {
      t: 0,
      jugadores: [j(0.5, "rival"), j(0.8, "nosotros")],
      balon: { x: 0.5, y: 0.56 },
    };
    expect(poseedor(m).lado).toBe("rival");
    expect(poseedor({ ...m, balon: null }).lado).toBeNull();
  });

  it("tramos, pérdidas, recuperaciones, salida de balón, conducción y robo rápido", () => {
    const tramos = tramosDePosesion(partidoSimulado());
    expect(tramos.map((s) => s.lado)).toEqual(["nosotros", "rival", "nosotros", "rival"]);
    expect(tramos[0]!.desdePortero).toBe(true);
    expect(tramos[0]!.conduccion).toBe(true);
    const ev = jugadasDeTramos(tramos);
    const tipos = ev.map((e) => e.tipo);
    expect(tipos.filter((t) => t === "salidaBalon")).toHaveLength(1);
    expect(tipos.filter((t) => t === "perdida")).toHaveLength(2);
    expect(tipos.filter((t) => t === "recuperacion")).toHaveLength(1);
    const robo = ev.find((e) => e.tipo === "recuperacion")!;
    expect(robo.etiquetas).toContain(ETIQUETA_ROBO_RAPIDO);
    expect(ev.find((e) => e.tipo === "salidaBalon")!.etiquetas).toContain(ETIQUETA_CONDUCCION);
  });

  it("los huecos cortos sin balón no cortan la posesión", () => {
    const ms = partidoSimulado().map((m) => (m.t > 5 && m.t < 6.5 ? { ...m, balon: null } : m));
    expect(tramosDePosesion(ms).map((s) => s.lado)).toEqual([
      "nosotros",
      "rival",
      "nosotros",
      "rival",
    ]);
  });
});

describe("buscar y resumir grupos", () => {
  const p = "p";
  const e = (parte: 1 | 2, t: number, tipo: Evento["tipo"], etiquetas?: string[]): Evento => ({
    ...crearEvento(p, parte, t, tipo),
    ...(etiquetas ? { etiquetas } : {}),
  });
  const evs: Evento[] = [
    e(1, 10, "salidaBalon", ["conducción"]),
    e(1, 15, "perdida"),
    e(1, 30, "salidaBalon"),
    e(1, 40, "tiroPuerta"),
    e(1, 60, "salidaBalon", ["conducción"]),
    e(1, 65, "perdida"),
    e(1, 66, "recuperacion"),
    e(2, 10, "posesionRival"),
    e(2, 12, "recuperacion"),
    e(2, 50, "posesionRival"),
    e(2, 58, "recuperacion"),
  ];

  it("entiende salidas de balón, robos rápidos y conducción", () => {
    expect(interpretarBusqueda("guárdame todos los clips de salidas de balón")).toEqual({
      tipos: ["salidaBalon"],
    });
    expect(interpretarBusqueda("robos antes de 3 segundos de ellos tener la posesión")).toEqual({
      tipos: ["recuperacion"],
      rapidoS: 3,
    });
    expect(filtrarJugadas(evs, interpretarBusqueda("robos antes de 3 segundos"))).toHaveLength(2);
    expect(
      filtrarJugadas(evs, interpretarBusqueda("salidas de balón con conducción")),
    ).toHaveLength(2);
  });

  it("resumen del grupo con etiquetas", () => {
    const salidas = evs.filter((x) => x.tipo === "salidaBalon");
    expect(resumenDeGrupo(salidas, evs)).toEqual([
      "2 de 3 acabaron en pérdida en menos de 10 s y 1 en tiro nuestro.",
      "Con «conducción»: 2 de 3; de ellas 2 acabaron en pérdida y 0 en tiro.",
    ]);
  });
});

describe("sin balón visible", () => {
  it("decide por los jugadores más cercanos al foco de la cámara", () => {
    const m: Muestra = {
      t: 0,
      balon: null,
      foco: { x: 0.5, y: 0.6 },
      jugadores: [j(0.48, "rival"), j(0.52, "rival"), j(0.55, "nosotros"), j(0.95, "nosotros")],
    };
    expect(poseedor(m).lado).toBe("rival");
    expect(poseedor({ ...m, foco: { x: 0.95, y: 0.6 } }).lado).toBe("nosotros");
    expect(poseedor({ ...m, foco: undefined }).lado).toBeNull();
  });
});
