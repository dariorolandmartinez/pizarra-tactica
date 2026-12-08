import {
  configuracionesAdmitidas,
  probarH264,
  RESOLUCIONES_16_9,
  type PruebaH264,
  type Resolucion,
} from "./configuracion";
import { exportarConMediaRecorder, hayMediaRecorder } from "./mediarecorder";
import {
  esCancelacion,
  mensajeDeError,
  type OpcionesExportacion,
  type ResultadoExportacion,
} from "./tipos";
import { hayWebCodecs } from "./capacidades";
import { exportarConWebCodecs } from "./webcodecs";

export interface OpcionesExportarVideo extends OpcionesExportacion {
  /** Salta WebCodecs y usa MediaRecorder (para probar el plan B en dispositivos con WebCodecs). */
  readonly forzarPlanB?: boolean;
  /** Resultados de isConfigSupported ya calculados (si no, se calculan aquí). */
  readonly pruebasH264?: readonly PruebaH264[];
  /** Resoluciones a probar, de mayor a menor (16:9 por defecto). */
  readonly resoluciones?: readonly Resolucion[];
}

const MAX_INTENTOS_WEBCODECS = 2;

/**
 * Exporta con WebCodecs + Mediabunny si es posible; si no hay WebCodecs, no admite H.264
 * o falla, pasa automáticamente a MediaRecorder. Los motivos quedan en `avisos`.
 */
export async function exportarVideo(op: OpcionesExportarVideo): Promise<ResultadoExportacion> {
  const avisos: string[] = [];

  if (op.forzarPlanB) {
    avisos.push("Plan B forzado desde el panel de diagnóstico.");
  } else if (!hayWebCodecs()) {
    avisos.push("Este navegador no tiene WebCodecs: se usa MediaRecorder.");
  } else {
    const pruebas = op.pruebasH264 ?? (await probarH264(op.fps, op.resoluciones));
    const admitidas = configuracionesAdmitidas(pruebas);
    if (admitidas.length === 0) {
      avisos.push("WebCodecs no admite ninguna configuración H.264: se usa MediaRecorder.");
    }
    for (const candidato of admitidas.slice(0, MAX_INTENTOS_WEBCODECS)) {
      try {
        const r = await exportarConWebCodecs(candidato, op);
        return { ...r, avisos: [...avisos, ...r.avisos] };
      } catch (e) {
        if (esCancelacion(e)) throw e;
        avisos.push(
          `WebCodecs falló con ${candidato.codec} ${candidato.ancho}×${candidato.alto}: ${mensajeDeError(e)}`,
        );
      }
    }
  }

  if (!hayMediaRecorder()) {
    throw new Error(
      [...avisos, "MediaRecorder tampoco está disponible: no se puede exportar vídeo."].join(" "),
    );
  }
  const planB = (op.resoluciones ?? RESOLUCIONES_16_9).at(-1);
  const r = await exportarConMediaRecorder({
    ...op,
    resolucionPlanB: planB ? { ancho: planB.ancho, alto: planB.alto } : undefined,
  });
  return { ...r, avisos: [...avisos, ...r.avisos] };
}
