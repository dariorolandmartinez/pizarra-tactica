import type { InfoNavegador } from "./navegador";
import type { ResumenFps } from "./medidorFps";

export interface ResumenArrastre extends ResumenFps {
  readonly redibujosPorSegundo: number;
  readonly simultaneosMax: number;
}

export interface ResumenExportacion {
  readonly metodo: string;
  readonly descripcionConfig: string;
  readonly mime: string;
  readonly tiempoMs: number;
  readonly bytes: number;
  readonly fotogramas: number;
  readonly duracionS: number;
  readonly avisos: readonly string[];
}

export interface DatosInforme {
  readonly navegador: InfoNavegador | null;
  readonly pantalla: string;
  readonly ultimoPuntero: string | null;
  readonly lapizDetectado: boolean;
  readonly ultimoArrastre: ResumenArrastre | null;
  readonly webcodecs: boolean;
  readonly mediaRecorder: boolean;
  readonly h264Admitidas: readonly string[] | null;
  readonly tiposMediaRecorder: readonly { tipo: string; soportado: boolean }[];
  readonly exportaciones: readonly ResumenExportacion[];
}

export function formatearBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatearSegundos(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

export function describirArrastre(r: ResumenArrastre): string {
  return (
    `${r.media.toFixed(1)} fps de media (peor segundo ${r.peorSegundo.toFixed(1)}), ` +
    `${r.fotogramasLentos} fotogramas lentos de ${r.fotogramas}, ` +
    `${r.redibujosPorSegundo.toFixed(1)} redibujos/s, ${r.simultaneosMax} arrastre(s) simultáneo(s)`
  );
}

export function describirExportacion(e: ResumenExportacion): string {
  const velocidad = e.tiempoMs > 0 ? (e.duracionS * 1000) / e.tiempoMs : 0;
  return (
    `${e.metodo} · ${e.descripcionConfig} · ${formatearSegundos(e.tiempoMs)} ` +
    `(${velocidad.toFixed(2)}× tiempo real) · ${formatearBytes(e.bytes)} · ${e.fotogramas} fotogramas`
  );
}

/** Texto plano para copiar y pegar (y anotar en CLAUDE.md). */
export function textoInforme(d: DatosInforme): string {
  const n = d.navegador;
  const lineas = [
    "Diagnóstico · Pizarra táctica (Fase 0)",
    `Navegador: ${n ? `${n.nombre} ${n.version}` : "?"}`,
    `Sistema: ${n?.sistema ?? "?"}${n?.modelo ? ` · modelo ${n.modelo}` : ""}`,
    `Pantalla: ${d.pantalla}`,
    `Último puntero: ${d.ultimoPuntero ?? "—"} · lápiz detectado: ${d.lapizDetectado ? "sí" : "no"}`,
    `Arrastre: ${d.ultimoArrastre ? describirArrastre(d.ultimoArrastre) : "sin medir"}`,
    `WebCodecs: ${d.webcodecs ? "sí" : "no"}`,
    `H.264 admitido (WebCodecs): ${
      d.h264Admitidas === null
        ? "comprobando…"
        : d.h264Admitidas.length
          ? d.h264Admitidas.join(", ")
          : "ninguno"
    }`,
    `MediaRecorder: ${d.mediaRecorder ? "sí" : "no"} · ${
      d.tiposMediaRecorder
        .filter((t) => t.soportado)
        .map((t) => t.tipo)
        .join(", ") || "sin tipos"
    }`,
  ];
  d.exportaciones.forEach((e, i) => {
    lineas.push(`Exportación ${i + 1}: ${describirExportacion(e)}`);
    e.avisos.forEach((a) => lineas.push(`  · ${a}`));
  });
  return lineas.join("\n");
}
