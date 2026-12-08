import { describe, expect, it } from "vitest";
import {
  candidatosH264,
  configEncoder,
  configuracionesAdmitidas,
  resolucionesPara,
  resumirAdmitidas,
  type PruebaH264,
} from "./configuracion";

describe("candidatos H.264", () => {
  const cands = candidatosH264();

  it("prueba 1080p antes que 720p y hardware antes que cualquiera", () => {
    expect(cands[0]).toMatchObject({ ancho: 1920, aceleracion: "prefer-hardware", perfil: "High" });
    const primero720 = cands.findIndex((c) => c.ancho === 1280);
    expect(cands.slice(0, primero720).every((c) => c.ancho === 1920)).toBe(true);
    expect(cands[3]).toMatchObject({ ancho: 1920, aceleracion: "no-preference" });
  });

  it("usa niveles suficientes para cada resolución", () => {
    expect(cands.filter((c) => c.ancho === 1920).every((c) => c.codec.endsWith("28"))).toBe(true);
    expect(cands.filter((c) => c.ancho === 1280).every((c) => c.codec.endsWith("1F"))).toBe(true);
  });

  it("todas las dimensiones son pares", () => {
    expect(cands.every((c) => c.ancho % 2 === 0 && c.alto % 2 === 0)).toBe(true);
  });

  it("la configuración del codificador pide formato AVC para Mediabunny", () => {
    const cfg = configEncoder(cands[0]!, 30);
    expect(cfg.avc).toEqual({ format: "avc" });
    expect(cfg.framerate).toBe(30);
  });

  it("se queda con las admitidas respetando el orden de preferencia", () => {
    const pruebas: PruebaH264[] = cands.map((c) => ({
      ...c,
      soportado: c.ancho === 1280 || (c.perfil === "Main" && c.aceleracion === "no-preference"),
    }));
    const admitidas = configuracionesAdmitidas(pruebas);
    expect(admitidas[0]).toMatchObject({
      ancho: 1920,
      perfil: "Main",
      aceleracion: "no-preference",
    });
    expect(admitidas[1]).toMatchObject({
      ancho: 1280,
      aceleracion: "prefer-hardware",
      perfil: "High",
    });
  });

  it("resume las admitidas por resolución y aceleración", () => {
    const pruebas: PruebaH264[] = cands.map((c) => ({
      ...c,
      soportado: c.aceleracion === "no-preference" || (c.ancho === 1280 && c.perfil !== "High"),
    }));
    expect(resumirAdmitidas(pruebas)).toEqual([
      "1920×1080 · hardware: no · cualquiera: High, Main, Baseline",
      "1280×720 · hardware: Main, Baseline · cualquiera: High, Main, Baseline",
    ]);
  });
});

describe("resoluciones según la forma del campo", () => {
  it("fútbol 7 horizontal: múltiplos de 16 y dentro del nivel 4.0", () => {
    const [alta, media] = resolucionesPara(64.8 / 44.8);
    for (const r of [alta!, media!]) {
      expect(r.ancho % 16).toBe(0);
      expect(r.alto % 16).toBe(0);
    }
    expect((alta!.ancho / 16) * (alta!.alto / 16)).toBeLessThanOrEqual(8192);
    expect((media!.ancho / 16) * (media!.alto / 16)).toBeLessThanOrEqual(3600);
    expect(alta!.ancho / alta!.alto).toBeCloseTo(64.8 / 44.8, 1);
  });

  it("vertical (móvil): más alto que ancho", () => {
    const [alta] = resolucionesPara(44.8 / 64.8);
    expect(alta!.alto).toBeGreaterThan(alta!.ancho);
  });

  it("los candidatos usan el nivel de cada resolución", () => {
    const cands = candidatosH264(resolucionesPara(1.4));
    expect(cands[0]!.codec).toBe("avc1.640028");
    expect(cands.at(-1)!.codec).toBe("avc1.42E01F");
  });
});
