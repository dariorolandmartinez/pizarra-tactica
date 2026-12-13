import { describe, expect, it } from "vitest";
import { filtrarJugadas, interpretarBusqueda } from "./buscar";
import {
  alertas,
  describirEvento,
  marcador,
  porDorsal,
  posesion,
  resumen,
  tiemposDeRecuperacion,
  tramos,
} from "./estadisticas";
import {
  alternarCrono,
  convocatoriaDe,
  crearEvento,
  crearPartido,
  leerDorsales,
  tiempoCrono,
  type Evento,
  type Parte,
  type TipoEvento,
  type Zona,
} from "./partido";

const partido = crearPartido({
  rival: "Maracena",
  fecha: 0,
  campo: "f7",
  colorPropio: "#1d4ed8",
  colorRival: "#dc2626",
  convocatoria: convocatoriaDe([1, 4, 5, 8, 10, 11, 9], [2, 3]),
});
const conDuracion = { ...partido, duracionParte: [1500, 1500] as const };

function ev(parte: Parte, t: number, tipo: TipoEvento, zona?: Zona, dorsal?: number): Evento {
  return {
    ...crearEvento(partido.id, parte, t, tipo),
    ...(zona ? { zona } : {}),
    ...(dorsal !== undefined ? { dorsal } : {}),
  };
}

describe("partido", () => {
  it("lee dorsales escritos de cualquier manera y arma la convocatoria", () => {
    expect(leerDorsales("1 4, 5-8 10 10")).toEqual([1, 4, 5, 8, 10]);
    const c = convocatoriaDe([1, 4], [4, 7]);
    expect(c).toEqual([
      { dorsal: 1, nombre: "", titular: true },
      { dorsal: 4, nombre: "", titular: true },
      { dorsal: 7, nombre: "", titular: false },
    ]);
  });

  it("cronómetro para etiquetar en directo", () => {
    let c = alternarCrono({ acumulado: 0, desde: null }, 1000);
    expect(tiempoCrono(c, 6000)).toBe(5);
    c = alternarCrono(c, 11000);
    expect(tiempoCrono(c, 99000)).toBe(10);
  });
});

describe("estadísticas", () => {
  const eventos = [
    ev(1, 30, "posesionNuestra"),
    ev(1, 60, "perdida", "propio", 4),
    ev(1, 63, "recuperacion", "propio", 8),
    ev(1, 120, "tiroPuerta", undefined, 9),
    ev(1, 200, "gol", undefined, 9),
    ev(1, 230, "recuperacion", "rival", 10),
    ev(1, 300, "perdida", "rival", 10),
    ev(1, 310, "recuperacion", "rival", 11),
    ev(2, 50, "golRival"),
    ev(2, 100, "parada", undefined, 1),
    ev(2, 150, "cornerRival"),
    ev(2, 160, "tiroRivalFuera"),
  ];

  it("marcador, tiros, córners y pérdidas por zona", () => {
    expect(marcador(eventos)).toEqual({ nosotros: 1, rival: 1 });
    const r = resumen(conDuracion, eventos);
    expect(r.tiros.nosotros).toEqual({ total: 2, aPuerta: 2 });
    expect(r.tiros.rival).toEqual({ total: 3, aPuerta: 2 });
    expect(r.corners).toEqual({ nosotros: 0, rival: 1 });
    expect(r.perdidas).toEqual({ total: 2, propio: 1, rival: 1 });
    expect(r.recuperaciones).toEqual({ total: 3, propio: 1, rival: 2 });
    expect(r.paradas).toBe(1);
  });

  it("un partido entero: tiros a puerta y fuera, córners y goles de los dos, por partes", () => {
    // 1ª parte en dos vídeos de 15 min: lo marcado en el segundo vídeo va del minuto 15 al 30.
    const partidoCompleto = [
      ev(1, 100, "tiroPuerta", undefined, 9),
      ev(1, 300, "tiroFuera", undefined, 10),
      ev(1, 400, "corner"),
      ev(1, 950, "gol", undefined, 9),
      ev(1, 1200, "corner"),
      ev(1, 1300, "tiroRivalFuera"),
      ev(1, 1700, "parada", undefined, 1),
      ev(2, 200, "cornerRival"),
      ev(2, 210, "golRival"),
      ev(2, 600, "tiroFuera", undefined, 11),
      ev(2, 900, "tiroPuerta", undefined, 8),
      ev(2, 1000, "gol", undefined, 8),
    ];
    const largo = { ...partido, duracionParte: [1800, 1500] as const };
    const total = resumen(largo, partidoCompleto);
    expect(total.goles).toEqual({ nosotros: 2, rival: 1 });
    expect(total.tiros.nosotros).toEqual({ total: 6, aPuerta: 4 });
    expect(total.tiros.rival).toEqual({ total: 3, aPuerta: 2 });
    expect(total.corners).toEqual({ nosotros: 2, rival: 1 });
    expect(total.paradas).toBe(1);
    const primera = resumen(largo, partidoCompleto, 1);
    expect(primera.goles).toEqual({ nosotros: 1, rival: 0 });
    expect(primera.tiros.nosotros).toEqual({ total: 3, aPuerta: 2 });
    expect(primera.tiros.rival).toEqual({ total: 2, aPuerta: 1 });
    expect(primera.corners).toEqual({ nosotros: 2, rival: 0 });
    const segunda = resumen(largo, partidoCompleto, 2);
    expect(segunda.goles).toEqual({ nosotros: 1, rival: 1 });
    expect(segunda.tiros.nosotros).toEqual({ total: 3, aPuerta: 2 });
    expect(segunda.corners).toEqual({ nosotros: 0, rival: 1 });
    expect(marcador(partidoCompleto)).toEqual({ nosotros: 2, rival: 1 });
  });

  it("tiempo de recuperación tras pérdida", () => {
    expect(tiemposDeRecuperacion(eventos, 1)).toEqual([3, 10]);
    expect(resumen(conDuracion, eventos, 1).recuperacionMedia).toBe(6.5);
  });

  it("posesión estimada a partir de las jugadas que cambian el balón", () => {
    // 1ª: nuestra 30→60, rival 60→63, nuestra 63→200, rival 200→230 (tras el gol), nuestra
    // 230→300, rival 300→310, nuestra 310→1500.
    const p = posesion(eventos, 1, 1500);
    expect(p).toEqual({ nosotros: 30 + 137 + 70 + 1190, rival: 3 + 30 + 10 });
    expect(resumen(conDuracion, eventos, 1).posesion).toBe(97);
  });

  it("tramos de 10 minutos", () => {
    const ts = tramos(conDuracion, eventos);
    expect(ts.map((t) => [t.parte, t.desde, t.hasta])).toEqual([
      [1, 0, 600],
      [1, 600, 1200],
      [1, 1200, 1500],
      [2, 0, 600],
      [2, 600, 1200],
      [2, 1200, 1500],
    ]);
    expect(ts[0]!.conteo.perdida).toBe(2);
  });

  it("avisa de un tramo con el triple de pérdidas y de cambios entre partes", () => {
    const muchas = [
      ...[700, 720, 740, 760, 780, 800].map((t) => ev(1, t, "perdida", "propio")),
      ev(1, 100, "perdida", "propio"),
      ev(2, 100, "perdida", "propio"),
      ev(2, 1300, "perdida", "propio"),
    ];
    const avisos = alertas(conDuracion, muchas);
    expect(avisos.some((a) => /min 10 y el 20 de la 1ª parte .*pérdidas/.test(a))).toBe(true);
    expect(avisos).toContain("Pérdidas en campo propio: 7 en la 1ª parte y 2 en la 2ª.");
  });

  it("avisa si se tarda mucho más en recuperar en la 2ª parte", () => {
    const evs = [
      ev(1, 10, "perdida"),
      ev(1, 13, "recuperacion"),
      ev(1, 100, "perdida"),
      ev(1, 103, "recuperacion"),
      ev(2, 10, "perdida"),
      ev(2, 17, "recuperacion"),
      ev(2, 100, "perdida"),
      ev(2, 107, "recuperacion"),
    ];
    expect(alertas(conDuracion, evs)).toContain(
      "En la 1ª parte recuperabais el balón en 3 s de media tras perder y en la 2ª en 7 s.",
    );
  });

  it("por dorsal", () => {
    const filas = porDorsal(eventos);
    expect(filas.map((f) => f.dorsal)).toEqual([1, 4, 8, 9, 10, 11]);
    const nueve = filas.find((f) => f.dorsal === 9)!;
    expect(nueve.conteo.gol).toBe(1);
    const diez = filas.find((f) => f.dorsal === 10)!;
    expect(diez.perdidas).toEqual({ propio: 0, rival: 1 });
    expect(diez.recuperaciones).toEqual({ propio: 0, rival: 1 });
  });

  it("describe una jugada", () => {
    expect(describirEvento(ev(2, 725, "perdida", "propio", 7))).toBe(
      "2ª 12:05 · Pérdida · campo propio · #7",
    );
  });
});

describe("buscador de jugadas", () => {
  it("entiende frases sencillas", () => {
    expect(interpretarBusqueda("Pérdidas en campo propio de la 2ª parte")).toEqual({
      tipos: ["perdida"],
      parte: 2,
      zona: "propio",
    });
    expect(interpretarBusqueda("goles del 9")).toEqual({ tipos: ["gol"], dorsal: 9 });
    expect(interpretarBusqueda("córners en contra")).toEqual({ tipos: ["cornerRival"] });
    expect(interpretarBusqueda("tiros a puerta del rival")).toEqual({
      tipos: ["golRival", "parada"],
    });
    expect(interpretarBusqueda("robos en campo contrario primera parte")).toEqual({
      tipos: ["recuperacion"],
      parte: 1,
      zona: "rival",
    });
    expect(interpretarBusqueda("pelotazos")).toEqual({ tipos: ["balonLargo"] });
  });

  it("filtra", () => {
    const evs = [ev(1, 1, "perdida", "propio"), ev(2, 2, "perdida", "rival"), ev(2, 3, "gol")];
    expect(filtrarJugadas(evs, interpretarBusqueda("pérdidas campo propio"))).toHaveLength(1);
    expect(filtrarJugadas(evs, interpretarBusqueda("segunda parte"))).toHaveLength(2);
  });
});
