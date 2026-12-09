import { describe, expect, it } from "vitest";
import { crearEvento, type Evento, type TipoEvento } from "../partidos/partido";
import { patronesDeGoles, porMarcador } from "./goles";

const ev = (t: number, tipo: TipoEvento, extra: Partial<Evento> = {}): Evento => ({
  ...crearEvento("p", 1, t, tipo),
  ...extra,
});

describe("los goles en el análisis", () => {
  it("dice de dónde vienen los goles", () => {
    const eventos = [
      ev(100, "perdida", { zona: "propio" }),
      ev(115, "golRival"),
      ev(400, "cornerRival"),
      ev(410, "golRival"),
      ev(600, "recuperacion", { zona: "rival" }),
      ev(612, "gol"),
    ];
    const p = patronesDeGoles(eventos);
    expect(p.find((x) => x.id === "goles-en-contra")!.descripcion).toBe(
      "De 2 goles en contra, 1 tras una pérdida nuestra (1 en campo propio), 1 tras córner (en los 30 s anteriores).",
    );
    expect(p.find((x) => x.id === "goles-a-favor")!.descripcion).toContain(
      "1 tras recuperar (1 robando en campo rival)",
    );
  });

  it("separa el juego ganando, empatando y perdiendo", () => {
    const eventos = [
      ev(60, "perdida"),
      ev(600, "golRival"), // 10 min empatando
      ev(700, "perdida"),
      ev(800, "perdida"),
      ev(1200, "gol"), // 10 min perdiendo
      ev(1500, "tiroPuerta"), // 5 min empatando más
    ];
    const r = porMarcador(eventos);
    expect(r.empatando.segundos).toBe(900);
    expect(r.perdiendo.segundos).toBe(600);
    expect(r.perdiendo.perdidas).toBe(2);
    const p = patronesDeGoles(eventos).find((x) => x.id === "segun-marcador");
    expect(p?.descripcion).toContain("perdiendo: 10 min, 2 pérdidas");
  });
});
