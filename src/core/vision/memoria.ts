import type { EjemploEquipo } from "./equipos";
import type { AjustesPosesion } from "./posesion";
import { N_RASGOS, TIPOS_POSIBLES, VENTANAS, type ModeloPosibles } from "./posibles";

/**
 * La «memoria» de la IA: lo que ha aprendido de Darío (jugadores de cada equipo por camisetas y
 * ajustes entrenados con sus revisiones). Se guarda en un archivo para no perderla y pasarla del
 * PC al portátil.
 */
export interface MemoriaIA {
  readonly tipo: "memoria-ia-pizarra";
  readonly version: 1;
  readonly creada: number;
  readonly equipos: Readonly<Record<string, readonly EjemploEquipo[]>>;
  readonly ajustes: AjustesPosesion | null;
  /** Lo aprendido para proponer córners, tiros y goles (si ya se entrenó). */
  readonly posibles?: ModeloPosibles;
}

/** Un modelo de «posibles» bien formado (o null). */
export function leerModeloPosibles(d: unknown): ModeloPosibles | null {
  const m = d as Partial<ModeloPosibles> | null | undefined;
  if (!m || m.version !== 1 || !m.pesos || !m.ejemplos) return null;
  const largo = N_RASGOS * VENTANAS.length;
  for (const g of TIPOS_POSIBLES) {
    const p = m.pesos[g];
    if (!p || !esNumero(p.b) || !Array.isArray(p.w) || p.w.length !== largo) return null;
    if (!p.w.every(esNumero) || !esNumero(m.ejemplos[g])) return null;
  }
  return m as ModeloPosibles;
}

const esNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const EQUIPOS = new Set(["nosotros", "rival", "portero", "otro"]);

/** Lee un archivo de memoria; null si no lo es o está estropeado. */
export function leerMemoria(texto: string): MemoriaIA | null {
  let d: unknown;
  try {
    d = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!d || typeof d !== "object") return null;
  const m = d as Record<string, unknown>;
  if (m.tipo !== "memoria-ia-pizarra" || m.version !== 1) return null;
  const equipos: Record<string, EjemploEquipo[]> = {};
  for (const [clave, lista] of Object.entries((m.equipos ?? {}) as Record<string, unknown>)) {
    if (!Array.isArray(lista)) continue;
    equipos[clave] = lista.flatMap((e: unknown) => {
      const x = e as { equipo?: unknown; color?: unknown };
      const c = x.color;
      return typeof x.equipo === "string" &&
        EQUIPOS.has(x.equipo) &&
        Array.isArray(c) &&
        c.length === 3 &&
        c.every(esNumero)
        ? [
            {
              equipo: x.equipo as EjemploEquipo["equipo"],
              color: [c[0] as number, c[1] as number, c[2] as number] as const,
            },
          ]
        : [];
    });
  }
  const a = m.ajustes as Record<string, unknown> | null | undefined;
  const ajustes =
    a && esNumero(a.hueco) && esNumero(a.minimo) && esNumero(a.radioFoco) && esNumero(a.vecinos)
      ? { hueco: a.hueco, minimo: a.minimo, radioFoco: a.radioFoco, vecinos: a.vecinos }
      : null;
  const posibles = leerModeloPosibles(m.posibles);
  return {
    tipo: "memoria-ia-pizarra",
    version: 1,
    creada: esNumero(m.creada) ? m.creada : 0,
    equipos,
    ajustes,
    ...(posibles ? { posibles } : {}),
  };
}

/** Une la memoria de un archivo con la actual: lo del archivo manda en las mismas camisetas. */
export function unirMemoria(actual: MemoriaIA, archivo: MemoriaIA): MemoriaIA {
  return {
    ...actual,
    equipos: { ...actual.equipos, ...archivo.equipos },
    ajustes: archivo.ajustes ?? actual.ajustes,
    ...((archivo.posibles ?? actual.posibles)
      ? { posibles: archivo.posibles ?? actual.posibles }
      : {}),
  };
}
