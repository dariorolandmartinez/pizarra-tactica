import { describe, expect, it } from "vitest";
import { aNombreDeArchivo, nombreArchivo } from "./guardar";

describe("nombreArchivo", () => {
  it("usa fecha y hora locales con ceros a la izquierda", () => {
    expect(nombreArchivo(new Date(2026, 0, 5, 9, 3, 7), "mp4")).toBe(
      "pizarra-prototipo-20260105-090307.mp4",
    );
  });
});

describe("aNombreDeArchivo", () => {
  it("quita acentos, símbolos y espacios", () => {
    expect(aNombreDeArchivo("Rondo 4×2 (fútbol 7)")).toBe("rondo-4x2-futbol-7");
    expect(aNombreDeArchivo("  Salida de balón: 2-3-1  ")).toBe("salida-de-balon-2-3-1");
  });

  it("usa el nombre por defecto si no queda nada", () => {
    expect(aNombreDeArchivo("¿¡!?")).toBe("pizarra");
  });
});
