import { describe, expect, it } from "vitest";
import { describirExportacion, formatearBytes, textoInforme } from "./informe";

describe("informe de diagnóstico", () => {
  it("formatea tamaños", () => {
    expect(formatearBytes(512)).toBe("512 B");
    expect(formatearBytes(2048)).toBe("2.0 KB");
    expect(formatearBytes(3 * 1024 * 1024)).toBe("3.00 MB");
  });

  it("calcula la velocidad respecto a tiempo real", () => {
    const t = describirExportacion({
      metodo: "WebCodecs + Mediabunny",
      descripcionConfig: "avc1.640028",
      mime: "video/mp4",
      tiempoMs: 5000,
      bytes: 1024 * 1024,
      fotogramas: 300,
      duracionS: 10,
      avisos: [],
    });
    expect(t).toContain("2.00× tiempo real");
    expect(t).toContain("5.0 s");
  });

  it("incluye las exportaciones y sus avisos", () => {
    const texto = textoInforme({
      navegador: { nombre: "Google Chrome", version: "142", sistema: "Android 14", modelo: "TB" },
      pantalla: "1280×800 @2x",
      ultimoPuntero: "touch",
      lapizDetectado: false,
      ultimoArrastre: null,
      webcodecs: true,
      mediaRecorder: true,
      h264Admitidas: [],
      tiposMediaRecorder: [{ tipo: "video/webm", soportado: true }],
      exportaciones: [
        {
          metodo: "MediaRecorder",
          descripcionConfig: "video/webm",
          mime: "video/webm",
          tiempoMs: 10_000,
          bytes: 100,
          fotogramas: 300,
          duracionS: 10,
          avisos: ["Plan B forzado"],
        },
      ],
    });
    expect(texto).toContain("Google Chrome 142");
    expect(texto).toContain("modelo TB");
    expect(texto).toContain("H.264 admitido (WebCodecs): ninguno");
    expect(texto).toContain("  · Plan B forzado");
  });
});
