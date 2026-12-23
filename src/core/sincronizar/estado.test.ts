import { describe, expect, it } from "vitest";
import { estadoDeSincronizacion } from "./estado";

describe("estado de la sincronización", () => {
  it("sin cuenta, pendiente o al día", () => {
    expect(estadoDeSincronizacion({ conectado: false, ultima: null, ultimoCambio: 50 })).toEqual({
      tipo: "sin-cuenta",
    });
    // Conectada pero nunca sincronizada: hay que subir.
    expect(estadoDeSincronizacion({ conectado: true, ultima: null, ultimoCambio: 0 })).toEqual({
      tipo: "pendiente",
      ultima: null,
    });
    expect(estadoDeSincronizacion({ conectado: true, ultima: 100, ultimoCambio: 150 })).toEqual({
      tipo: "pendiente",
      ultima: 100,
    });
    expect(estadoDeSincronizacion({ conectado: true, ultima: 100, ultimoCambio: 90 })).toEqual({
      tipo: "al-dia",
      ultima: 100,
    });
    // Sesión cerrada en este dispositivo pero ya sincronizó alguna vez: sigue contando.
    expect(estadoDeSincronizacion({ conectado: false, ultima: 100, ultimoCambio: 120 }).tipo).toBe(
      "pendiente",
    );
  });
});
