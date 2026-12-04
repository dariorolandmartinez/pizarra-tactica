import { describe, expect, it } from "vitest";
import { nombreArchivo } from "./guardar";

describe("nombreArchivo", () => {
  it("usa fecha y hora locales con ceros a la izquierda", () => {
    expect(nombreArchivo(new Date(2026, 0, 5, 9, 3, 7), "mp4")).toBe(
      "pizarra-prototipo-20260105-090307.mp4",
    );
  });
});
