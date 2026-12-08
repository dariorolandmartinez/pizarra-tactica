import { ELEMENTOS } from "../model/elementos";
import { esAMedida, type Campo, type TipoElemento, type Vista } from "../model/pizarra";

/**
 * Asistente gratuito: Darío elige (o escribe) una situación y la app coloca a los jugadores.
 * Todo es cálculo local, sin IA ni conexión. Este archivo define el «plan» que rellenan tanto
 * los botones como la frase escrita; `generar.ts` lo convierte en fichas.
 */

export type Situacion =
  "salida" | "presion" | "ataque" | "partido" | "rondo" | "posesion" | "libre";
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

/** Modo libre: grupos de cosas («5 rojos en círculo», «4 conos alrededor»). */
export type ObjetoLibre =
  | "jugador"
  | "comodin"
  | "portero"
  | "balon"
  | "cono"
  | "pica"
  | "aro"
  | "valla"
  | "miniPorteria"
  | "porteria"
  | "muneco"
  | "escalera";
export type FormaGrupo =
  "sueltos" | "circulo" | "fila" | "alrededor" | "medio" | "esquinas" | "enfrentadas";

export interface GrupoLibre {
  objeto: ObjetoLibre;
  cantidad: number;
  forma: FormaGrupo;
  /** Sin color = el de siempre de ese objeto. */
  color?: string;
}

export interface PlanAsistente {
  situacion: Situacion;
  vista: Vista;
  propio: EquipoPlan;
  rival: EquipoPlan;
  defensa: Defensa;
  bloque: Bloque;
  balon: boolean;
  /** Lo que se coloca en el modo libre. */
  grupos: GrupoLibre[];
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
  libre: {
    nombre: "Libre",
    descripcion:
      "Lo que quieras: jugadores, comodines, conos, balones… en círculo, sueltos, en fila…",
  },
};

export const ORDEN_SITUACIONES: readonly Situacion[] = [
  "libre",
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
  return s !== "rondo" && s !== "posesion" && s !== "libre";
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
  const vistaEspacio: Vista = esAMedida(campo.tipo) ? "completo" : "medio";
  const base = {
    defensa: "pares" as Defensa,
    bloque: "alto" as Bloque,
    balon: true,
    grupos: [] as GrupoLibre[],
  };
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
    case "libre":
      return {
        ...base,
        situacion,
        vista: vistaEspacio,
        propio: equipo(n, false, cp),
        rival: equipo(n, false, cr),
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

/** Cómo se llama cada cosa, su elemento, su color y cómo se coloca si no se dice. */
export const OBJETOS_LIBRES: Record<
  ObjetoLibre,
  {
    tipo: TipoElemento;
    uno: string;
    varios: string;
    femenino: boolean;
    color: string;
    forma: FormaGrupo;
    cantidad: number;
  }
> = {
  jugador: {
    tipo: "jugador",
    uno: "jugador",
    varios: "jugadores",
    femenino: false,
    color: COLOR_PROPIO,
    forma: "sueltos",
    cantidad: 5,
  },
  comodin: {
    tipo: "jugador",
    uno: "comodín",
    varios: "comodines",
    femenino: false,
    color: "#facc15",
    forma: "medio",
    cantidad: 1,
  },
  portero: {
    tipo: "jugador",
    uno: "portero",
    varios: "porteros",
    femenino: false,
    color: "#16a34a",
    forma: "sueltos",
    cantidad: 1,
  },
  balon: {
    tipo: "balon",
    uno: "balón",
    varios: "balones",
    femenino: false,
    color: ELEMENTOS.balon.color,
    forma: "medio",
    cantidad: 1,
  },
  cono: {
    tipo: "cono",
    uno: "cono",
    varios: "conos",
    femenino: false,
    color: ELEMENTOS.cono.color,
    forma: "alrededor",
    cantidad: 4,
  },
  pica: {
    tipo: "pica",
    uno: "pica",
    varios: "picas",
    femenino: true,
    color: ELEMENTOS.pica.color,
    forma: "fila",
    cantidad: 5,
  },
  aro: {
    tipo: "aro",
    uno: "aro",
    varios: "aros",
    femenino: false,
    color: ELEMENTOS.aro.color,
    forma: "fila",
    cantidad: 5,
  },
  valla: {
    tipo: "valla",
    uno: "valla",
    varios: "vallas",
    femenino: true,
    color: ELEMENTOS.valla.color,
    forma: "fila",
    cantidad: 4,
  },
  miniPorteria: {
    tipo: "miniPorteria",
    uno: "mini portería",
    varios: "mini porterías",
    femenino: true,
    color: ELEMENTOS.miniPorteria.color,
    forma: "enfrentadas",
    cantidad: 2,
  },
  porteria: {
    tipo: "porteria",
    uno: "portería",
    varios: "porterías",
    femenino: true,
    color: ELEMENTOS.porteria.color,
    forma: "enfrentadas",
    cantidad: 2,
  },
  muneco: {
    tipo: "muneco",
    uno: "muñeco",
    varios: "muñecos",
    femenino: false,
    color: ELEMENTOS.muneco.color,
    forma: "fila",
    cantidad: 4,
  },
  escalera: {
    tipo: "escalera",
    uno: "escalera",
    varios: "escaleras",
    femenino: true,
    color: ELEMENTOS.escalera.color,
    forma: "fila",
    cantidad: 1,
  },
};

export const ORDEN_OBJETOS = Object.keys(OBJETOS_LIBRES) as ObjetoLibre[];

export const FORMAS: Record<FormaGrupo, string> = {
  sueltos: "sueltos",
  circulo: "en círculo",
  fila: "en fila",
  alrededor: "alrededor",
  medio: "en medio",
  esquinas: "en las esquinas",
  enfrentadas: "enfrentadas",
};
const ORDEN_FORMAS = Object.keys(FORMAS) as FormaGrupo[];

export function siguienteForma(f: FormaGrupo): FormaGrupo {
  return ORDEN_FORMAS[(ORDEN_FORMAS.indexOf(f) + 1) % ORDEN_FORMAS.length]!;
}

export const MAX_GRUPO = 30;

const COLORES_EQUIPOS = [COLOR_PROPIO, COLOR_RIVAL, "#facc15", "#16a34a", "#f97316", "#a855f7"];

/** Color de jugadores que aún no usa ningún grupo (azul, después rojo…). */
export function colorJugadoresLibre(grupos: readonly GrupoLibre[]): string {
  const usados = new Set(
    grupos.filter((g) => OBJETOS_LIBRES[g.objeto].tipo === "jugador").map(colorDeGrupo),
  );
  return COLORES_EQUIPOS.find((c) => !usados.has(c)) ?? COLOR_PROPIO;
}

export function colorDeGrupo(g: GrupoLibre): string {
  return g.color ?? OBJETOS_LIBRES[g.objeto].color;
}

export function grupoPorDefecto(objeto: ObjetoLibre, grupos: readonly GrupoLibre[]): GrupoLibre {
  const o = OBJETOS_LIBRES[objeto];
  return {
    objeto,
    cantidad: o.cantidad,
    forma: o.forma,
    ...(objeto === "jugador" ? { color: colorJugadoresLibre(grupos) } : {}),
  };
}

const NOMBRE_COLOR: Record<string, string> = {
  "#1d4ed8": "azul",
  "#0ea5e9": "celeste",
  "#dc2626": "rojo",
  "#f97316": "naranja",
  "#facc15": "amarillo",
  "#16a34a": "verde",
  "#a855f7": "morado",
  "#ec4899": "rosa",
  "#111827": "negro",
  "#ffffff": "blanco",
};

function adjetivoColor(hex: string, femenino: boolean, plural: boolean): string | undefined {
  let c = NOMBRE_COLOR[hex.toLowerCase()];
  if (!c) return undefined;
  if (femenino && c.endsWith("o")) c = `${c.slice(0, -1)}a`;
  if (plural) c = /[aeo]$/.test(c) ? `${c}s` : `${c}es`;
  return c;
}

/** «5 jugadores rojos en círculo». El color solo se dice si no es el de siempre. */
export function textoGrupo(g: GrupoLibre): string {
  const o = OBJETOS_LIBRES[g.objeto];
  const plural = g.cantidad !== 1;
  const partes = [String(g.cantidad), plural ? o.varios : o.uno];
  if (g.color && (g.objeto === "jugador" || g.color !== o.color)) {
    const adj = adjetivoColor(g.color, o.femenino, plural);
    if (adj) partes.push(adj);
  }
  partes.push(FORMAS[g.forma]);
  return partes.join(" ");
}

/** Resumen en una línea de lo que se va a colocar. */
export function resumirPlan(plan: PlanAsistente): string {
  if (plan.situacion === "libre") {
    const cosas = plan.grupos.length ? plan.grupos.map(textoGrupo) : ["nada todavía"];
    return ["Libre", ...cosas, plan.vista === "medio" ? "Medio campo" : "Campo completo"].join(
      " · ",
    );
  }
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
