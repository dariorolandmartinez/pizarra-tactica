import { describe, expect, it } from "vitest";
import { MedidorFps } from "./medidorFps";

function simular(intervalosMs: number[]): MedidorFps {
  const m = new MedidorFps();
  let t = 1000;
  m.fotograma(t);
  for (const d of intervalosMs) {
    t += d;
    m.fotograma(t);
  }
  return m;
}

describe("MedidorFps", () => {
  it("sin fotogramas no hay resumen", () => {
    expect(new MedidorFps().resumen()).toBeNull();
    expect(simular([]).resumen()).toBeNull();
  });

  it("a 60 Hz constantes mide ~60 fps y ningún fotograma lento", () => {
    const r = simular(Array(180).fill(1000 / 60)).resumen()!;
    expect(r.media).toBeCloseTo(60, 5);
    expect(r.peorSegundo).toBeCloseTo(60, 0);
    expect(r.fotogramasLentos).toBe(0);
    expect(r.fotogramas).toBe(180);
  });

  it("detecta tirones y baja el peor segundo", () => {
    const intervalos = [...Array(60).fill(1000 / 60), ...Array(30).fill(1000 / 30)];
    const r = simular(intervalos).resumen()!;
    expect(r.fotogramasLentos).toBe(30);
    expect(r.peorSegundo).toBeLessThan(45);
    expect(r.media).toBeLessThan(60);
  });
});
