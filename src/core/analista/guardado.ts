import { nuevoId } from "../util/id";
import type { Respuesta } from "./responder";

/** Respuesta del Analista IA guardada en el «pack» de un partido. */
export interface AnalisisGuardado {
  readonly id: string;
  readonly partidoId: string;
  readonly creado: number;
  readonly pregunta: string;
  readonly respuesta: Respuesta;
}

export function crearAnalisis(
  partidoId: string,
  pregunta: string,
  respuesta: Respuesta,
  ahora: number = Date.now(),
): AnalisisGuardado {
  // Copia sin sugerencias (no tienen sentido guardadas).
  const { sugerencias: _s, ...resto } = respuesta;
  void _s;
  return { id: nuevoId(), partidoId, creado: ahora, pregunta, respuesta: structuredClone(resto) };
}
