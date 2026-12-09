import { describe, expect, it } from "vitest";
import {
  entenderBusqueda,
  filtrarJugadas,
  interpretarBusqueda,
  nombreDeFiltro,
  tieneEtiquetas,
} from "../partidos/buscar";
import { crearEvento, type Evento } from "../partidos/partido";
import { resumenDeGrupo } from "../analista/grupo";
import {
  colorCamisa,
  distanciaColor,
  distanciaRasgo,
  esCesped,
  gananciasBlanco,
  hexARgb,
  kMedias,
  rgbAHex,
  type RGB,
} from "./color";
import { aprenderEquipos, clasificarColor } from "./equipos";
import {
  ETIQUETA_CONDUCCION,
  ETIQUETA_ROBO_RAPIDO,
  jugadasDeTramos,
  pesosPorDeteccion,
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

  it("separa césped y camisetas (el flúor no es césped)", () => {
    expect(esCesped([50, 140, 50])).toBe(true);
    expect(esCesped([95, 115, 85])).toBe(true); // artificial apagado
    expect(esCesped([190, 240, 60])).toBe(false); // peto flúor
    expect(esCesped(azul)).toBe(false);
    expect(colorCamisa([azul, azul, [50, 140, 50], azul, azul, azul, azul])).toEqual([30, 60, 200]);
    expect(
      colorCamisa([
        [50, 140, 50],
        [55, 150, 52],
      ]),
    ).toBeNull();
    expect(hexARgb("#dc2626")).toEqual([220, 38, 38]);
    expect(distanciaColor(azul, rojo)).toBeGreaterThan(distanciaColor(azul, [40, 70, 190]));
  });

  it("quita el tono azulado de la cámara y el granate deja de parecer gris", () => {
    // Fotograma con dominante azul (cielo, gradas…): el granate se ve casi gris.
    const fotograma: RGB[] = [
      ...Array.from({ length: 30 }, (): RGB => [120, 125, 160]),
      ...Array.from({ length: 10 }, (): RGB => [60, 60, 90]),
    ];
    const g = gananciasBlanco(fotograma);
    expect(g[2]).toBeLessThan(1);
    const granate = colorCamisa(
      Array.from({ length: 8 }, (): RGB => [75, 59, 80]),
      g,
    )!;
    expect(granate[0]).toBeGreaterThan(granate[2]); // ya tira a rojo
    expect(gananciasBlanco([[50, 140, 50]])).toEqual([1, 1, 1]);
  });

  it("la distancia de matiz pesa más que la de luz", () => {
    // Mismo blanco en sombra y al sol, frente a un granate de la misma luz que la sombra.
    expect(distanciaRasgo([200, 200, 205], [110, 110, 115])).toBeLessThan(
      distanciaRasgo([110, 110, 115], [140, 80, 100]) * 1.5,
    );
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

  it("empareja colores apagados del vídeo (granate grisáceo y blanco azulado) con rojo y blanco", () => {
    // Lo que se midió en el vídeo de prueba tras el balance de blancos.
    const colores: RGB[] = [
      ...Array.from({ length: 40 }, (_, i): RGB => [99 + (i % 5), 89, 87 - (i % 3)]),
      ...Array.from({ length: 33 }, (_, i): RGB => [81, 81 + (i % 4), 103 + (i % 5)]),
    ];
    const rojoBlanco = aprenderEquipos(colores, {
      nosotros: "#dc2626",
      rival: "#ffffff",
      portero: "#facc15",
    });
    expect(clasificarColor([100, 88, 86], rojoBlanco)).toBe("nosotros");
    expect(clasificarColor([82, 82, 105], rojoBlanco)).toBe("rival");
    // Un grupo grande intermedio (sombras, manchas) no puede ser el portero.
    const conMezcla = aprenderEquipos(
      [...colores, ...Array.from({ length: 15 }, (): RGB => [118, 111, 103])],
      { nosotros: "#dc2626", rival: "#ffffff", portero: "#facc15" },
    );
    expect(conMezcla.equipos).not.toContain("portero");
    // Y al revés si mi equipo es el blanco.
    const blancoRojo = aprenderEquipos(colores, {
      nosotros: "#ffffff",
      rival: "#dc2626",
      portero: "#facc15",
    });
    expect(clasificarColor([100, 88, 86], blancoRojo)).toBe("rival");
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
  it("compensa que un equipo se detecte menos que el otro", () => {
    const foco: Muestra = {
      t: 0,
      balon: null,
      foco: { x: 0.5, y: 0.55 },
      jugadores: [j(0.5, "rival"), j(0.52, "rival"), j(0.48, "nosotros")],
    };
    expect(poseedor(foco).lado).toBe("rival");
    // En todo el vídeo se ven el triple de rivales que de los nuestros.
    const visto: JugadorVisto[] = [
      j(0.1, "nosotros"),
      j(0.2, "rival"),
      j(0.3, "rival"),
      j(0.4, "rival"),
    ];
    const pesos = pesosPorDeteccion([
      { t: 0, balon: null, jugadores: visto },
      { t: 1, balon: null, jugadores: visto },
    ]);
    expect(pesos.nosotros).toBeGreaterThan(1);
    expect(pesos.rival).toBeLessThan(1);
    expect(poseedor(foco, pesos).lado).toBe("nosotros");
  });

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

describe("el buscador entiende frases libres", () => {
  const f = (t: string) => interpretarBusqueda(t);
  it("las frases de Darío", () => {
    expect(f("campo propio").zona).toBe("propio");
    expect(f("campo rival").zona).toBe("rival");
    expect(f("pérdidas en campo contrario")).toEqual({ tipos: ["perdida"], zona: "rival" });
    expect(f("salida de balón con conducción")).toEqual({
      tipos: ["salidaBalon"],
      etiquetas: ["conducción"],
    });
    expect(f("salida de balón con paredes")).toEqual({
      tipos: ["salidaBalon"],
      etiquetas: ["paredes"],
    });
    expect(f("envíos largos").tipos).toEqual(["balonLargo"]);
    expect(f("pelotazos del rival").tipos).toEqual(["balonLargoRival"]);
    expect(f("pérdida y recuperación").tipos).toEqual(["perdida", "recuperacion"]);
  });

  it("más formas de decirlo", () => {
    expect(f("nos roban en nuestro campo")).toEqual({ tipos: ["perdida"], zona: "propio" });
    expect(f("salir jugando desde atrás").tipos).toEqual(["salidaBalon"]);
    expect(f("pérdidas que acaban en tiro")).toEqual({
      tipos: ["perdida"],
      seguidaDe: ["golRival", "parada", "tiroRivalFuera"],
    });
    expect(f("contraataques").seguidaDe).toEqual(["gol", "tiroPuerta", "tiroFuera"]);
    expect(f("goles del 9 en la segunda parte")).toEqual({ tipos: ["gol"], parte: 2, dorsal: 9 });
    expect(f("recuperaciones entre el minuto 10 y el 20").minutos).toEqual({
      desde: 10,
      hasta: 20,
    });
    expect(f("pérdidas en los últimos 5 minutos").minutos).toEqual({ ultimos: 5 });
    expect(f("salidas de balón por banda").etiquetas).toEqual(["banda"]);
    expect(f("cambios de la segunda parte")).toEqual({ tipos: ["cambio"], parte: 2 });
  });

  it("dice lo que no entiende y no confunde al rival con una etiqueta", () => {
    expect(entenderBusqueda("salidas de balón rápidas").sinEntender).toEqual(["rapidas"]);
    expect(
      entenderBusqueda("guárdame las salidas de balón con paredes contra Maracena", ["Maracena"])
        .filtro,
    ).toEqual({ tipos: ["salidaBalon"], etiquetas: ["paredes"] });
  });

  it("las etiquetas casan por la raíz y las seguidas por el tiempo", () => {
    const e = { ...crearEvento("p", 1, 10, "salidaBalon"), etiquetas: ["central conduce"] };
    expect(tieneEtiquetas(e, ["conducción"])).toBe(true);
    expect(tieneEtiquetas(e, ["paredes"])).toBe(false);
    const perdida = crearEvento("p", 1, 30, "perdida");
    const tiro = crearEvento("p", 1, 40, "tiroRivalFuera");
    const otra = crearEvento("p", 1, 100, "perdida");
    expect(filtrarJugadas([perdida, tiro, otra], f("pérdidas que acaban en tiro"))).toEqual([
      perdida,
    ]);
  });
});

describe("buscar y resumir grupos", () => {
  it("pone nombre a la búsqueda para la carpeta de los clips", () => {
    expect(
      nombreDeFiltro(interpretarBusqueda("salidas de balón con conducción de la 1ª parte")),
    ).toBe("Salidas de balón con conducción · 1ª parte");
    expect(nombreDeFiltro(interpretarBusqueda("robos antes de 3 segundos"))).toBe(
      "Robos antes de 3 s",
    );
    expect(nombreDeFiltro(interpretarBusqueda("pérdidas en campo propio"))).toBe(
      "Pérdidas en campo propio",
    );
  });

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
