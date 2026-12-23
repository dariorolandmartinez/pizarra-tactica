import { nuevoId } from "../util/id";
import type { Pizarra, TipoElemento } from "../model/pizarra";

/**
 * Sesión de entrenamiento: varios ejercicios de la pizarra en orden, cada uno con sus minutos,
 * material, reglas y consignas. El tiempo total y el material necesario salen de aquí.
 */
export interface EjercicioSesion {
  /** Ejercicio de «Mis ejercicios» (si se borra, la sesión lo enseña como «ya no está»). */
  readonly ejercicioId: string;
  readonly minutos: number;
  readonly material: string;
  readonly reglas: string;
  readonly consignas: string;
}

export interface Sesion {
  readonly id: string;
  readonly titulo: string;
  /** Día de la sesión (ms, medianoche local). */
  readonly fecha: number;
  readonly equipo: string;
  readonly objetivo: string;
  readonly jugadores: number | null;
  readonly notas: string;
  readonly ejercicios: readonly EjercicioSesion[];
  readonly creada: number;
  /** Cuándo cambió por última vez (para sincronizar). */
  readonly actualizado: number;
}

export const MINUTOS_POR_DEFECTO = 15;

export function crearSesion(
  datos: Partial<Pick<Sesion, "titulo" | "fecha" | "equipo" | "objetivo" | "jugadores">>,
  ahora: number,
): Sesion {
  return {
    id: nuevoId(),
    titulo: datos.titulo?.trim() || "Sesión",
    fecha: datos.fecha ?? ahora,
    equipo: datos.equipo ?? "",
    objetivo: datos.objetivo ?? "",
    jugadores: datos.jugadores ?? null,
    notas: "",
    ejercicios: [],
    creada: ahora,
    actualizado: ahora,
  };
}

/** Material por tipo (sin jugadores) y petos por color. */
export interface Conteo {
  readonly material: Partial<Record<Exclude<TipoElemento, "jugador">, number>>;
  readonly petos: Readonly<Record<string, number>>;
}

const NOMBRES: Record<Exclude<TipoElemento, "jugador">, [string, string]> = {
  balon: ["balón", "balones"],
  cono: ["cono", "conos"],
  pica: ["pica", "picas"],
  escalera: ["escalera", "escaleras"],
  porteria: ["portería", "porterías"],
  miniPorteria: ["mini portería", "mini porterías"],
  valla: ["valla", "vallas"],
  aro: ["aro", "aros"],
  muneco: ["muñeco", "muñecos"],
};
const ORDEN = Object.keys(NOMBRES) as Exclude<TipoElemento, "jugador">[];

/** Nombre de cada color de la paleta para los petos. */
const COLORES: Record<string, [string, string]> = {
  "#1d4ed8": ["azul", "azules"],
  "#0ea5e9": ["celeste", "celestes"],
  "#dc2626": ["rojo", "rojos"],
  "#f97316": ["naranja", "naranjas"],
  "#facc15": ["amarillo", "amarillos"],
  "#16a34a": ["verde", "verdes"],
  "#a855f7": ["morado", "morados"],
  "#ec4899": ["rosa", "rosas"],
  "#111827": ["negro", "negros"],
  "#ffffff": ["blanco", "blancos"],
};

/** Lo que hace falta para montar un ejercicio, contado en su dibujo. */
export function conteoDeEjercicio(doc: Pizarra): Conteo {
  const material: Partial<Record<Exclude<TipoElemento, "jugador">, number>> = {};
  const petos: Record<string, number> = {};
  for (const e of doc.elementos) {
    if (e.tipo === "jugador") {
      const c = e.color.toLowerCase();
      petos[c] = (petos[c] ?? 0) + 1;
    } else {
      material[e.tipo] = (material[e.tipo] ?? 0) + 1;
    }
  }
  return { material, petos };
}

/**
 * Material de la sesión entera: el MÁXIMO de cada cosa entre los ejercicios (lo de un ejercicio
 * sirve para el siguiente), no la suma.
 */
export function conteoNecesario(docs: readonly Pizarra[]): Conteo {
  const material: Partial<Record<Exclude<TipoElemento, "jugador">, number>> = {};
  const petos: Record<string, number> = {};
  for (const d of docs) {
    const c = conteoDeEjercicio(d);
    for (const [t, n] of Object.entries(c.material) as [
      Exclude<TipoElemento, "jugador">,
      number,
    ][]) {
      material[t] = Math.max(material[t] ?? 0, n);
    }
    for (const [color, n] of Object.entries(c.petos)) petos[color] = Math.max(petos[color] ?? 0, n);
  }
  return { material, petos };
}

/** «6 petos rojos, 5 petos azules, 12 conos, 3 balones» (vacío si no hay nada). */
export function textoConteo(c: Conteo): string {
  const partes: string[] = [];
  for (const [color, n] of Object.entries(c.petos).sort((a, b) => b[1] - a[1])) {
    const nombre = COLORES[color];
    partes.push(
      nombre
        ? `${n} ${n === 1 ? "peto" : "petos"} ${n === 1 ? nombre[0] : nombre[1]}`
        : `${n} ${n === 1 ? "peto" : "petos"} de otro color`,
    );
  }
  for (const t of ORDEN) {
    const n = c.material[t];
    if (n) partes.push(`${n} ${n === 1 ? NOMBRES[t][0] : NOMBRES[t][1]}`);
  }
  return partes.join(", ");
}

export function minutosTotales(s: Pick<Sesion, "ejercicios">): number {
  return s.ejercicios.reduce((total, e) => total + (Number.isFinite(e.minutos) ? e.minutos : 0), 0);
}

/** «1 h 15 min», «45 min». */
export function textoMinutos(m: number): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h === 0 ? `${r} min` : r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/** Añade ejercicios al final, con el material de su dibujo ya escrito. */
export function anadirEjercicios(s: Sesion, docs: readonly Pizarra[], ahora: number): Sesion {
  const nuevos = docs.map((d) => ({
    ejercicioId: d.id,
    minutos: MINUTOS_POR_DEFECTO,
    material: textoConteo(conteoDeEjercicio(d)),
    reglas: "",
    consignas: "",
  }));
  return { ...s, ejercicios: [...s.ejercicios, ...nuevos], actualizado: ahora };
}

/** Mueve el ejercicio `i` arriba (−1) o abajo (+1). */
export function moverEjercicio(s: Sesion, i: number, delta: -1 | 1, ahora: number): Sesion {
  const j = i + delta;
  if (i < 0 || j < 0 || i >= s.ejercicios.length || j >= s.ejercicios.length) return s;
  const lista = [...s.ejercicios];
  [lista[i], lista[j]] = [lista[j]!, lista[i]!];
  return { ...s, ejercicios: lista, actualizado: ahora };
}

export function quitarEjercicio(s: Sesion, i: number, ahora: number): Sesion {
  return { ...s, ejercicios: s.ejercicios.filter((_, k) => k !== i), actualizado: ahora };
}

export function cambiarEjercicio(
  s: Sesion,
  i: number,
  cambios: Partial<Omit<EjercicioSesion, "ejercicioId">>,
  ahora: number,
): Sesion {
  return {
    ...s,
    ejercicios: s.ejercicios.map((e, k) => (k === i ? { ...e, ...cambios } : e)),
    actualizado: ahora,
  };
}
