import type { Campo, Vista } from "../model/pizarra";

/**
 * Asistente gratuito: Darío elige (o escribe) una situación y la app coloca a los jugadores.
 * Todo es cálculo local, sin IA ni conexión. Este archivo define el «plan» que rellenan tanto
 * los botones como la frase escrita; `generar.ts` lo convierte en fichas.
 */

export type Situacion = "salida" | "presion" | "ataque" | "partido" | "rondo" | "posesion";
/** Cómo defiende el equipo sin balón: cada uno con su par o colocado en su sistema. */
export type Defensa = "pares" | "sistema";
export type Bloque = "alto" | "medio" | "bajo";
export type Equipo = "propio" | "rival";

export interface EquipoPlan {
  /** Jugadores de campo, sin contar el portero. */
  jugadores: number;
  /** Líneas de atrás adelante (2-3-1 = [2, 3, 1]); null = el sistema habitual para ese número. */
  sistema: number[] | null;
  portero: boolean;
  color: string;
}

export interface PlanAsistente {
  situacion: Situacion;
  vista: Vista;
  propio: EquipoPlan;
  rival: EquipoPlan;
  defensa: Defensa;
  bloque: Bloque;
  balon: boolean;
  /** Solo si la frase pide otro campo («fútbol 11»). */
  campo?: "f7" | "f11";
}

export const SITUACIONES: Record<Situacion, { nombre: string; descripcion: string }> = {
  salida: {
    nombre: "Salida de balón",
    descripcion: "Mi equipo sale desde su portero y el rival presiona.",
  },
  presion: {
    nombre: "Presión alta",
    descripcion: "El rival sale desde su portero y mi equipo presiona.",
  },
  ataque: {
    nombre: "Ataque contra defensa",
    descripcion: "Mi equipo ataca la portería y el rival defiende.",
  },
  partido: { nombre: "Partido", descripcion: "Los dos equipos en su sistema, campo completo." },
  rondo: { nombre: "Rondo", descripcion: "Mi equipo por fuera y el rival dentro." },
  posesion: { nombre: "Posesión", descripcion: "Mantener el balón dentro de un espacio." },
};

export const ORDEN_SITUACIONES: readonly Situacion[] = [
  "salida",
  "presion",
  "ataque",
  "partido",
  "rondo",
  "posesion",
];

export const BLOQUES: Record<Bloque, string> = {
  alto: "Bloque alto",
  medio: "Bloque medio",
  bajo: "Bloque bajo",
};

export const MAX_JUGADORES = 10;
export const COLOR_PROPIO = "#1d4ed8";
export const COLOR_RIVAL = "#dc2626";

/** Sistemas habituales según los jugadores de campo (el primero es el que se usa por defecto). */
const SUGERIDOS: Readonly<Record<number, readonly (readonly number[])[]>> = {
  1: [[1]],
  2: [[2], [1, 1]],
  3: [[2, 1], [1, 2], [3], [1, 1, 1]],
  4: [
    [2, 2],
    [1, 2, 1],
    [3, 1],
    [2, 1, 1],
  ],
  5: [
    [2, 2, 1],
    [2, 1, 2],
    [3, 2],
    [1, 3, 1],
  ],
  6: [
    [2, 3, 1],
    [3, 2, 1],
    [3, 1, 2],
    [2, 1, 2, 1],
    [3, 3],
    [2, 2, 2],
  ],
  7: [
    [3, 3, 1],
    [3, 2, 2],
    [2, 3, 2],
    [3, 1, 3],
  ],
  8: [
    [3, 3, 2],
    [3, 2, 3],
    [4, 3, 1],
    [3, 4, 1],
  ],
  9: [
    [4, 3, 2],
    [3, 4, 2],
    [4, 4, 1],
    [3, 3, 3],
  ],
  10: [
    [4, 4, 2],
    [4, 3, 3],
    [4, 2, 3, 1],
    [3, 5, 2],
    [5, 3, 2],
    [4, 1, 4, 1],
    [3, 4, 3],
  ],
};

export function sistemasPara(n: number): number[][] {
  return (SUGERIDOS[n] ?? []).map((s) => [...s]);
}

export function sistemaAuto(n: number): number[] {
  const sugerido = SUGERIDOS[n]?.[0];
  if (sugerido) return [...sugerido];
  if (n <= 0) return [];
  // Más de 10: líneas de 4 como mucho.
  const lineas: number[] = [];
  let quedan = n;
  while (quedan > 0) {
    const k = Math.min(4, quedan);
    lineas.push(k);
    quedan -= k;
  }
  return lineas;
}

export function sistemaValido(s: readonly number[] | null, n: number): s is number[] {
  return (
    !!s &&
    s.length > 0 &&
    s.every((k) => Number.isInteger(k) && k >= 1) &&
    s.reduce((a, b) => a + b, 0) === n
  );
}

/** Las líneas que se van a colocar: el sistema elegido si cuadra con el número, si no el habitual. */
export function lineasDe(e: EquipoPlan): number[] {
  return sistemaValido(e.sistema, e.jugadores) ? [...e.sistema] : sistemaAuto(e.jugadores);
}

export function textoSistema(s: readonly number[]): string {
  return s.join("-");
}

export function equipoConBalon(s: Situacion): Equipo {
  return s === "presion" ? "rival" : "propio";
}

/** Situaciones en las que un equipo ataca y el otro defiende (a pares o en sistema). */
export function usaDefensa(s: Situacion): boolean {
  return s === "salida" || s === "presion" || s === "ataque";
}

/** Si un equipo se coloca por líneas (y por tanto tiene sentido elegirle un sistema). */
export function usaSistema(plan: PlanAsistente, equipo: Equipo): boolean {
  if (plan.situacion === "partido") return true;
  if (!usaDefensa(plan.situacion)) return false;
  return equipo === equipoConBalon(plan.situacion) || plan.defensa === "sistema";
}

/** En rondo y posesión no hay porteros. */
export function usaPorteros(s: Situacion): boolean {
  return s !== "rondo" && s !== "posesion";
}

function equipo(jugadores: number, portero: boolean, color: string): EquipoPlan {
  return { jugadores, sistema: null, portero, color };
}

/** Plan de partida para una situación, con números pensados para el campo actual. */
export function planPorDefecto(
  situacion: Situacion,
  campo: Campo,
  colores: { propio: string; rival: string } = { propio: COLOR_PROPIO, rival: COLOR_RIVAL },
): PlanAsistente {
  const n = campo.tipo === "f11" ? 10 : 6;
  const grande = campo.tipo === "f11";
  const vistaEspacio: Vista = campo.tipo === "libre" ? "completo" : "medio";
  const base = { defensa: "pares" as Defensa, bloque: "alto" as Bloque, balon: true };
  const { propio: cp, rival: cr } = colores;
  switch (situacion) {
    case "salida":
      return {
        ...base,
        situacion,
        vista: "medio",
        propio: equipo(n, true, cp),
        rival: equipo(n - 1, false, cr),
      };
    case "presion":
      return {
        ...base,
        situacion,
        vista: "medio",
        propio: equipo(n, false, cp),
        rival: equipo(n, true, cr),
      };
    case "ataque":
      return {
        ...base,
        situacion,
        vista: "medio",
        propio: equipo(grande ? 5 : 4, false, cp),
        rival: equipo(grande ? 4 : 3, true, cr),
      };
    case "partido":
      return {
        ...base,
        defensa: "sistema",
        bloque: "medio",
        situacion,
        vista: "completo",
        propio: equipo(n, true, cp),
        rival: equipo(n, true, cr),
      };
    case "rondo":
      return {
        ...base,
        situacion,
        vista: vistaEspacio,
        propio: equipo(4, false, cp),
        rival: equipo(2, false, cr),
      };
    case "posesion":
      return {
        ...base,
        situacion,
        vista: vistaEspacio,
        propio: equipo(grande ? 5 : 4, false, cp),
        rival: equipo(grande ? 5 : 4, false, cr),
      };
  }
}

function textoEquipo(e: EquipoPlan, conSistema: boolean, conPortero: boolean): string {
  const partes = [String(e.jugadores)];
  if (conPortero && e.portero) partes.push("+ portero");
  if (conSistema && e.jugadores > 0) partes.push(`en ${textoSistema(lineasDe(e))}`);
  return partes.join(" ");
}

/** Resumen en una línea de lo que se va a colocar. */
export function resumirPlan(plan: PlanAsistente): string {
  const porteros = usaPorteros(plan.situacion);
  const partes: string[] = [SITUACIONES[plan.situacion].nombre];
  partes.push(`Mi equipo: ${textoEquipo(plan.propio, usaSistema(plan, "propio"), porteros)}`);
  if (plan.rival.jugadores > 0 || (porteros && plan.rival.portero)) {
    let rival = `Rival: ${textoEquipo(plan.rival, usaSistema(plan, "rival"), porteros)}`;
    if (usaDefensa(plan.situacion) && equipoConBalon(plan.situacion) === "propio") {
      rival += plan.defensa === "pares" ? " a pares" : ` · ${BLOQUES[plan.bloque].toLowerCase()}`;
    }
    partes.push(rival);
  } else {
    partes.push("Sin rival");
  }
  if (usaDefensa(plan.situacion) && equipoConBalon(plan.situacion) === "rival") {
    partes.push(
      plan.defensa === "pares"
        ? "Presión a pares"
        : `Presión en ${BLOQUES[plan.bloque].toLowerCase()}`,
    );
  }
  partes.push(plan.vista === "medio" ? "Medio campo" : "Campo completo");
  if (plan.campo) partes.push(plan.campo === "f7" ? "Fútbol 7" : "Fútbol 11");
  return partes.join(" · ");
}
