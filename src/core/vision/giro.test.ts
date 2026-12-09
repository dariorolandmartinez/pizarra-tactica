import { describe, expect, it } from "vitest";
import { campoPorGiro, centroDelGiro, desplazamiento, giroAcumulado, perfilColumnas } from "./giro";

/** Un «paisaje» de 600 px con bordes al azar; cada fotograma ve 160 px a partir de `desde`. */
function fotograma(paisaje: number[], desde: number, ancho = 160, alto = 20): Uint8Array {
  const img = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) img[y * ancho + x] = paisaje[desde + x]!;
  return img;
}

describe("giro de la cámara", () => {
  let semilla = 7;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const paisaje = Array.from({ length: 600 }, () => (azar() < 0.15 ? 255 : 40));

  it("mide cuánto se ha movido el fondo", () => {
    const a = perfilColumnas(fotograma(paisaje, 200), 160, 20);
    const b = perfilColumnas(fotograma(paisaje, 215), 160, 20); // la cámara gira 15 px a la derecha
    const r = desplazamiento(a, b, 40);
    expect(r.dx).toBe(-15);
    expect(r.calidad).toBeGreaterThan(0.8);
  });

  it("acumula el giro y decide el campo con la cámara en el centro", () => {
    const posiciones = [
      100, 120, 150, 180, 220, 260, 300, 340, 380, 400, 380, 340, 300, 260, 220, 180, 140, 110,
    ];
    const giros = giroAcumulado(
      posiciones.map((d) => perfilColumnas(fotograma(paisaje, d), 160, 20)),
      50,
    );
    expect(giros[9]! - giros[0]!).toBeCloseTo(300 / 160, 1);
    const centro = centroDelGiro(giros)!;
    expect(campoPorGiro(giros[9]!, centro, "derecha")).toBe("rival");
    expect(campoPorGiro(giros[0]!, centro, "derecha")).toBe("propio");
    expect(campoPorGiro(giros[0]!, centro, "izquierda")).toBe("rival");
    expect(centroDelGiro([0, 0.01, 0.02, 0, 0.01, 0, 0.02, 0.01, 0, 0.01])).toBeNull();
  });
});
