import { describe, expect, it } from "vitest";
import { describirEvento } from "./estadisticas";
import { minutosPorJugador } from "./minutos";
import { convocatoriaDe, crearEvento, crearPartido, type Evento } from "./partido";

describe("minutos y cambios", () => {
  const partido = {
    ...crearPartido(
      {
        rival: "Maracena",
        fecha: 0,
        campo: "f7",
        colorPropio: "#dc2626",
        colorRival: "#ffffff",
        convocatoria: convocatoriaDe([1, 4, 5, 8, 10, 11, 9], [12, 3]),
      },
      0,
    ),
    duracionParte: [1500, 1500] as const,
  };
  const cambio = (parte: 1 | 2, t: number, sale: number, entra: number): Evento => ({
    ...crearEvento(partido.id, parte, t, "cambio"),
    dorsal: sale,
    entra,
  });

  it("cuenta los minutos con los cambios y la 2ª parte sigue con los que acabaron", () => {
    const eventos = [
      cambio(1, 600, 5, 12), // el 5 juega 10 min, el 12 entra
      { ...crearEvento(partido.id, 1, 700, "golRival") },
      cambio(2, 300, 12, 3),
    ];
    const m = new Map(minutosPorJugador(partido, eventos).map((x) => [x.dorsal, x]));
    expect(m.get(1)!.segundos).toBe(3000);
    expect(m.get(5)!.segundos).toBe(600);
    expect(m.get(12)!.segundos).toBe(900 + 300);
    expect(m.get(3)!.segundos).toBe(1200);
    expect(m.get(12)!.golesContra).toBe(1);
    expect(m.get(5)!.golesContra).toBe(0);
    expect(describirEvento(eventos[0]!)).toBe("1ª 10:00 · Cambio · sale el 5 · entra el 12");
  });
});
