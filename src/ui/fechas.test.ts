import { describe, expect, it } from "vitest";
import { haceCuanto } from "./fechas";

describe("haceCuanto", () => {
  const ahora = new Date(2026, 11, 8, 12, 0, 0).getTime();
  it("expresa el tiempo pasado en español", () => {
    expect(haceCuanto(ahora - 10_000, ahora)).toBe("ahora mismo");
    expect(haceCuanto(ahora - 5 * 60_000, ahora)).toBe("hace 5 minutos");
    expect(haceCuanto(ahora - 3 * 3600_000, ahora)).toBe("hace 3 horas");
    expect(haceCuanto(ahora - 86400_000, ahora)).toBe("ayer");
  });
});
