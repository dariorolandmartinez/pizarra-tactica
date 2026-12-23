import { estadoDePaso } from "../engine/animacion";
import { nuevoId } from "../util/id";
import { normalizarPizarra } from "./normalizar";
import type { Receta } from "./operaciones";
import { crearPaso, type Elemento, type Pizarra } from "./pizarra";

/**
 * Plantillas para reutilizar trabajo:
 * - «sistema»: una colocación (jugadores, porteros, balón y material de un paso) que se añade a
 *   cualquier ejercicio;
 * - «jugada»: un ejercicio entero (pasos, flechas, zonas…) del que se crean ejercicios nuevos.
 * Y el archivo de un ejercicio suelto para pasárselo a otro entrenador.
 */
export type TipoPlantilla = "sistema" | "jugada";

export interface Plantilla {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: TipoPlantilla;
  readonly creada: number;
  /** Cuándo cambió por última vez (para sincronizar). */
  readonly actualizado: number;
  readonly datos: Pizarra;
}

/** Sistema con la colocación del paso `paso` (sin pasos, flechas, zonas, textos ni dibujos). */
export function sistemaDesde(doc: Pizarra, paso: number, nombre: string, ahora: number): Plantilla {
  const { posiciones } = estadoDePaso(doc, paso);
  const elementos: Elemento[] = doc.elementos.map((e) => {
    const p = posiciones.get(e.id);
    return p ? { ...e, x: p.x, y: p.y, rotacion: p.rotacion } : e;
  });
  return {
    id: nuevoId(),
    nombre: nombre.trim() || "Sistema",
    tipo: "sistema",
    creada: ahora,
    actualizado: ahora,
    datos: {
      ...doc,
      id: nuevoId(),
      nombre: nombre.trim() || "Sistema",
      elementos,
      flechas: [],
      textos: [],
      zonas: [],
      dibujos: [],
      pasos: [crearPaso()],
    },
  };
}

/** Jugada con el ejercicio entero. */
export function jugadaDesde(doc: Pizarra, nombre: string, ahora: number): Plantilla {
  return {
    id: nuevoId(),
    nombre: nombre.trim() || doc.nombre,
    tipo: "jugada",
    creada: ahora,
    actualizado: ahora,
    datos: { ...structuredClone(doc), id: nuevoId() },
  };
}

/**
 * Receta (una sola acción para deshacer) que añade el sistema al ejercicio con ids nuevos. Si el
 * campo mide distinto, las posiciones se escalan al nuevo campo. Devuelve también los ids nuevos.
 */
export function recetaSistema(doc: Pizarra, sistema: Plantilla): { receta: Receta; ids: string[] } {
  const origen = sistema.datos.campo;
  const sx = doc.campo.largo / origen.largo;
  const sy = doc.campo.ancho / origen.ancho;
  const nuevos: Elemento[] = sistema.datos.elementos.map((e) => ({
    ...structuredClone(e),
    id: nuevoId(),
    x: e.x * sx,
    y: e.y * sy,
  }));
  const receta: Receta = (p) => {
    for (const e of nuevos) p.elementos.push(e);
  };
  return { receta, ids: nuevos.map((e) => e.id) };
}

/** Ejercicio nuevo a partir de una jugada (id nuevo, todo copiado). */
export function ejercicioDesdeJugada(jugada: Plantilla, nombre?: string): Pizarra {
  return {
    ...structuredClone(jugada.datos),
    id: nuevoId(),
    nombre: nombre?.trim() || jugada.nombre,
  };
}

/** Un nombre que no choque con los que ya hay: «Rondo», «Rondo (importado)», «Rondo (importado 2)»… */
export function nombreSinChocar(nombre: string, existentes: readonly string[]): string {
  const usados = new Set(existentes.map((n) => n.trim().toLowerCase()));
  if (!usados.has(nombre.trim().toLowerCase())) return nombre;
  for (let i = 1; ; i++) {
    const candidato = i === 1 ? `${nombre} (importado)` : `${nombre} (importado ${i})`;
    if (!usados.has(candidato.toLowerCase())) return candidato;
  }
}

export const TIPO_ARCHIVO_EJERCICIO = "pizarra-tactica-ejercicio";
export const EXTENSION_EJERCICIO = ".pizarra";

/** El archivo de un ejercicio suelto (JSON legible y versionado). */
export function archivoDeEjercicio(doc: Pizarra, ahora: number): string {
  return JSON.stringify({
    tipo: TIPO_ARCHIVO_EJERCICIO,
    version: 1,
    creado: ahora,
    ejercicio: doc,
  });
}

/**
 * Lee un archivo de ejercicio. El ejercicio vuelve SIEMPRE con id nuevo: importar nunca pisa uno
 * que ya exista. También acepta el ejercicio a secas (JSON de la pizarra). null si no vale.
 */
export function leerArchivoEjercicio(texto: string): Pizarra | null {
  let d: unknown;
  try {
    d = JSON.parse(texto);
  } catch {
    return null;
  }
  const o = d as { tipo?: unknown; ejercicio?: unknown } | null;
  const bruto = o && o.tipo === TIPO_ARCHIVO_EJERCICIO ? o.ejercicio : d;
  const doc = normalizarPizarra(bruto);
  return doc ? { ...doc, id: nuevoId() } : null;
}
