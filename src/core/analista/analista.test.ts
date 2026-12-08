import { describe, expect, it } from "vitest";
import {
  convocatoriaDe,
  crearEvento,
  crearPartido,
  type Evento,
  type Parte,
  type TipoEvento,
  type Zona,
} from "../partidos/partido";
import { entenderPregunta } from "./entender";
import { crearInforme, informeATexto } from "./informe";
import { balonesLargos, buscarPatrones } from "./patrones";
import { responder, type Contexto } from "./responder";

const partido = {
  ...crearPartido({
    rival: "Maracena",
    fecha: 1,
    campo: "f7",
    colorPropio: "#1d4ed8",
    colorRival: "#dc2626",
    convocatoria: convocatoriaDe([1, 4, 5, 8, 10, 11, 9], [2, 3]),
  }),
  duracionParte: [1500, 1500] as const,
};

function ev(parte: Parte, t: number, tipo: TipoEvento, zona?: Zona, dorsal?: number): Evento {
  return {
    ...crearEvento(partido.id, parte, t, tipo),
    ...(zona ? { zona } : {}),
    ...(dorsal !== undefined ? { dorsal } : {}),
  };
}

const eventos: Evento[] = [
  ev(1, 60, "perdida", "propio", 4),
  ev(1, 70, "tiroRivalFuera"),
  ev(1, 200, "perdida", "propio", 4),
  ev(1, 210, "golRival"),
  ev(1, 300, "recuperacion", "rival", 8),
  ev(1, 310, "tiroPuerta", undefined, 9),
  ev(1, 400, "recuperacion", "rival", 8),
  ev(1, 405, "gol", undefined, 9),
  ev(1, 500, "balonLargo", undefined, 5),
  ev(1, 503, "perdida", "rival", 5),
  ev(1, 600, "balonLargo", undefined, 5),
  ev(2, 100, "perdida", "propio", 4),
  ev(2, 900, "recuperacion", "propio", 8),
  ev(2, 1000, "parada", undefined, 1),
  ev(2, 1100, "parada", undefined, 1),
  ev(2, 1200, "balonLargoRival"),
];
const ctx: Contexto = { partidos: [partido], eventos, partidoId: partido.id };
const texto = (pregunta: string) => responder(pregunta, ctx).texto.join(" ");

describe("entender preguntas", () => {
  it("reconoce la intención y los filtros", () => {
    expect(entenderPregunta("¿Cuántas pérdidas en campo propio en la 2ª parte?")).toMatchObject({
      intencion: "contar",
      filtro: { tipos: ["perdida"], zona: "propio", parte: 2 },
    });
    expect(entenderPregunta("¿Quién pierde más balones?")).toMatchObject({
      intencion: "ranking",
      filtro: { tipos: ["perdida"] },
    });
    expect(entenderPregunta("¿En qué tramo nos llegan más?")).toMatchObject({
      intencion: "cuando",
      filtro: { tipos: ["golRival", "parada", "tiroRivalFuera"] },
    });
    expect(entenderPregunta("analiza el partido").intencion).toBe("informe");
    expect(entenderPregunta("qué patrones se repiten").intencion).toBe("patrones");
    expect(entenderPregunta("compara la 1ª y la 2ª parte").intencion).toBe("comparar");
    expect(entenderPregunta("sácame las pérdidas entre el minuto 10 y el 20")).toMatchObject({
      intencion: "jugadas",
      minutos: { desde: 10, hasta: 20 },
    });
  });
});

describe("responder", () => {
  it("las preguntas del guion de Darío", () => {
    expect(texto("¿Cuántos balones largos hemos enviado hoy y cuántos hemos ganado?")).toContain(
      "habéis enviado 2 balones largos: unos 1 se ganaron y 1 acabaron en pérdida",
    );
    expect(texto("¿Cuántos balones largos nos ha tirado el rival?")).toContain(
      "hay 1 balones largos rivales",
    );
    expect(texto("¿Cuántas paradas ha hecho nuestro portero?")).toContain("hay 2 paradas");
  });

  it("goles tras córner", () => {
    const conCorner = [...eventos, ev(2, 1300, "cornerRival"), ev(2, 1310, "golRival")];
    const r = responder("¿Cuántos goles hemos encajado tras córner?", {
      ...ctx,
      eventos: conCorner,
    });
    expect(r.texto[0]).toContain("hay 1 goles en contra tras córner");
  });

  it("cuenta con desglose por partes y zonas", () => {
    expect(texto("cuántas pérdidas")).toBe(
      "En este partido hay 4 pérdidas (3 en la 1ª parte y 1 en la 2ª; 3 en campo propio y 1 en campo rival).",
    );
    expect(texto("¿Cuántas pérdidas en campo propio en la 2ª parte?")).toBe(
      "En este partido hay 1 pérdidas en campo propio en la 2ª parte.",
    );
  });

  it("quién hace más", () => {
    const r = responder("¿Quién pierde más balones?", ctx);
    expect(r.texto[0]).toBe("El que más pérdidas: #4 con 3.");
    expect(r.jugadas).toHaveLength(3);
    expect(texto("quién recupera más")).toContain("#8 con 3");
  });

  it("en qué tramo", () => {
    expect(texto("¿En qué tramo perdemos más balones?")).toContain("1ª parte, min 0–10 (3)");
  });

  it("recuperación tras pérdida y posesión", () => {
    expect(texto("¿Cuánto tardamos en recuperar tras perder?")).toContain("recuperáis el balón en");
    expect(texto("posesión")).toContain("Posesión estimada");
  });

  it("patrones e informe con ejercicios para la pizarra", () => {
    const pats = buscarPatrones(eventos, partido);
    expect(pats.map((p) => p.id)).toContain("perdidas-peligrosas");
    expect(pats.map((p) => p.id)).toContain("robos-con-tiro");
    expect(pats.map((p) => p.id)).toContain("jugador-pierde");
    const inf = crearInforme(partido, eventos);
    expect(inf.resultado).toBe("Empate 1–1");
    expect(inf.mejorar.some((m) => m.includes("Salida de balón"))).toBe(true);
    expect(inf.recomendaciones.map((r) => r.frase)).toContain(
      "7 en 2-3-1 en medio campo y 5 presionando a pares",
    );
    expect(informeATexto(inf)).toContain("Ejercicios recomendados");
    expect(responder("hazme el informe", ctx).informe?.titulo).toBe("Informe · vs Maracena");
  });

  it("balones largos ganados (estimado)", () => {
    expect(balonesLargos(eventos).perdidos).toHaveLength(1);
  });

  it("sin datos o sin entender, ayuda con sugerencias", () => {
    expect(responder("hola", ctx).sugerencias?.length).toBeGreaterThan(3);
    expect(responder("cuántas pérdidas", { ...ctx, eventos: [] }).texto[0]).toContain(
      "aún no tiene jugadas",
    );
  });

  it("evolución entre partidos", () => {
    const otro = { ...partido, id: "otro", rival: "Atarfe", fecha: 0 };
    const evOtro = [ev(1, 10, "perdida")].map((e) => ({ ...e, partidoId: "otro" }));
    const r = responder("¿cómo evolucionamos partido a partido?", {
      partidos: [partido, otro],
      eventos: [...eventos, ...evOtro],
      partidoId: null,
    });
    expect(r.tabla?.filas.map((f) => f[0])).toEqual(["vs Atarfe", "vs Maracena"]);
    expect(r.texto.join(" ")).toContain("Pérdidas: 4 en el último partido");
  });
});
