/**
 * Candidatos H.264 para WebCodecs, en orden de preferencia: 1080p antes que 720p y, dentro de
 * cada resolución, codificador por hardware antes que cualquiera. Perfiles High, Main y Baseline.
 */
export interface CandidatoH264 {
  readonly codec: string;
  readonly perfil: "High" | "Main" | "Baseline";
  readonly nivel: string;
  readonly ancho: number;
  readonly alto: number;
  readonly bitrate: number;
  readonly aceleracion: HardwareAcceleration;
}

export interface PruebaH264 extends CandidatoH264 {
  readonly soportado: boolean;
  readonly error?: string;
}

const PERFILES = [
  { prefijo: "6400", perfil: "High" },
  { prefijo: "4D40", perfil: "Main" },
  { prefijo: "42E0", perfil: "Baseline" },
] as const;

const RESOLUCIONES = [
  { ancho: 1920, alto: 1080, nivelHex: "28", nivel: "4.0", bitrate: 8_000_000 },
  { ancho: 1280, alto: 720, nivelHex: "1F", nivel: "3.1", bitrate: 5_000_000 },
] as const;

const ACELERACIONES: readonly HardwareAcceleration[] = ["prefer-hardware", "no-preference"];

export function candidatosH264(): CandidatoH264[] {
  const out: CandidatoH264[] = [];
  for (const r of RESOLUCIONES) {
    for (const aceleracion of ACELERACIONES) {
      for (const p of PERFILES) {
        out.push({
          codec: `avc1.${p.prefijo}${r.nivelHex}`,
          perfil: p.perfil,
          nivel: r.nivel,
          ancho: r.ancho,
          alto: r.alto,
          bitrate: r.bitrate,
          aceleracion,
        });
      }
    }
  }
  return out;
}

/** Configuraciones admitidas, en el mismo orden de preferencia que las pruebas. */
export function configuracionesAdmitidas(pruebas: readonly PruebaH264[]): PruebaH264[] {
  return pruebas.filter((p) => p.soportado);
}

export function configEncoder(c: CandidatoH264, fps: number): VideoEncoderConfig {
  return {
    codec: c.codec,
    width: c.ancho,
    height: c.alto,
    bitrate: c.bitrate,
    bitrateMode: "variable",
    framerate: fps,
    hardwareAcceleration: c.aceleracion,
    latencyMode: "quality",
    avc: { format: "avc" },
  };
}

export function describirCandidato(c: CandidatoH264, fps: number): string {
  const acel = c.aceleracion === "prefer-hardware" ? "hardware" : "sin preferencia (hw o sw)";
  return `${c.codec} (H.264 ${c.perfil} ${c.nivel}) · ${c.ancho}×${c.alto} · ${fps} fps · ${c.bitrate / 1_000_000} Mbit/s · ${acel}`;
}

/** Pregunta al navegador qué candidatos admite. Nunca lanza: los fallos cuentan como no admitido. */
export async function probarH264(fps = 30): Promise<PruebaH264[]> {
  if (typeof VideoEncoder === "undefined") return [];
  const pruebas: PruebaH264[] = [];
  for (const c of candidatosH264()) {
    try {
      const r = await VideoEncoder.isConfigSupported(configEncoder(c, fps));
      pruebas.push({ ...c, soportado: r.supported === true });
    } catch (e) {
      pruebas.push({ ...c, soportado: false, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return pruebas;
}

/**
 * Resumen compacto para el panel: una línea por resolución con los perfiles admitidos
 * por hardware y sin preferencia. P. ej. "1920×1080 · hardware: High, Main · cualquiera: High".
 */
export function resumirAdmitidas(pruebas: readonly PruebaH264[]): string[] {
  const lineas: string[] = [];
  const resoluciones = [...new Set(pruebas.map((p) => `${p.ancho}×${p.alto}`))];
  for (const res of resoluciones) {
    const deRes = pruebas.filter((p) => `${p.ancho}×${p.alto}` === res && p.soportado);
    const perfiles = (a: HardwareAcceleration) =>
      deRes.filter((p) => p.aceleracion === a).map((p) => p.perfil);
    const hw = perfiles("prefer-hardware");
    const cualquiera = perfiles("no-preference");
    lineas.push(
      `${res} · hardware: ${hw.length ? hw.join(", ") : "no"} · cualquiera: ${
        cualquiera.length ? cualquiera.join(", ") : "no"
      }`,
    );
  }
  return lineas;
}
