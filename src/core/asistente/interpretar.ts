import type { Campo } from "../model/pizarra";
import {
  MAX_JUGADORES,
  planPorDefecto,
  type Bloque,
  type Equipo,
  type PlanAsistente,
  type Situacion,
} from "./plan";

/**
 * Entiende frases de fútbol sencillas en español («7 en 2-3-1 en medio campo y 5 presionando a
 * pares») y las convierte en un plan. No es una IA: busca números, sistemas y palabras clave.
 * Lo que no entiende se queda como estaba y Darío lo corrige con los botones.
 */

export interface Interpretacion {
  plan: PlanAsistente;
  /** false si no se ha reconocido nada de la frase. */
  entendido: boolean;
}

const NUMEROS: Record<string, string> = {
  dos: "2",
  tres: "3",
  cuatro: "4",
  cinco: "5",
  seis: "6",
  siete: "7",
  ocho: "8",
  nueve: "9",
  diez: "10",
  once: "11",
};

const COLORES: Record<string, string> = {
  azul: "#1d4ed8",
  celeste: "#0ea5e9",
  rojo: "#dc2626",
  naranja: "#f97316",
  amarillo: "#facc15",
  verde: "#16a34a",
  morado: "#a855f7",
  lila: "#a855f7",
  rosa: "#ec4899",
  negro: "#111827",
  blanco: "#ffffff",
};

/** «rojos», «roja», «azules» → color de la paleta. */
function colorDe(palabra: string): string | undefined {
  for (const [raiz, hex] of Object.entries(COLORES)) {
    if (new RegExp(`^${raiz.replace(/o$/, "")}(o|a|os|as|es|s)?$`).test(palabra)) return hex;
  }
  return undefined;
}

const CONTRA = new Set(["contra", "vs", "v", "x"]);
const RIVAL =
  /^(rival|rivales|contrario|contrarios|defensor|defensores|defensas|defienden|defiende|defendiendo|presion|presionando|presionan|presionen|presiona|presionar|presionadores|marcando|marcan|marcaje|pares|hombre|individual|dentro|robar|roban|ellos)$/;
const UNIDADES = /^(m|metros|mts|segundos|seg|minutos|min|pasos|toques|veces|%)$/;
const PORTERO = /^(portero|porteros|arquero|arqueros|guardameta)$/;

export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[–—]/g, "-")
    .replace(/[^a-z0-9+\- ]/g, " ")
    .replace(/\s*-\s*/g, "-")
    .replace(/\+/g, " + ")
    .replace(/(\d)\s*(x|vs|v)\s*(\d)/g, "$1 contra $3")
    .replace(/\s+/g, " ")
    .trim();
}

type Token =
  | { tipo: "palabra"; texto: string }
  | { tipo: "numero"; valor: number }
  | { tipo: "sistema"; lineas: number[] };

function tokenizar(t: string): Token[] {
  return t
    .split(" ")
    .filter(Boolean)
    .map((p): Token => {
      if (/^\d{1,2}(-\d{1,2}){1,4}$/.test(p)) {
        return { tipo: "sistema", lineas: p.split("-").map(Number) };
      }
      if (/^\d{1,3}$/.test(p)) return { tipo: "numero", valor: Number(p) };
      return { tipo: "palabra", texto: p };
    });
}

const palabra = (t: Token | undefined) => (t?.tipo === "palabra" ? t.texto : "");

/** A qué equipo se refiere el número en la posición i (undefined si no se sabe). */
function equipoDelNumero(tokens: Token[], i: number): Equipo | undefined {
  if (CONTRA.has(palabra(tokens[i - 1]))) return "rival";
  if (CONTRA.has(palabra(tokens[i + 1]))) return "propio";
  // Lo que sigue al número lo describe: «5 presionando», «4 defensores», «3 a pares».
  for (let j = i + 1; j <= i + 3 && j < tokens.length; j++) {
    const t = tokens[j]!;
    if (t.tipo === "numero") break;
    if (t.tipo === "palabra" && RIVAL.test(t.texto)) return "rival";
  }
  // Lo que va justo antes: «haciendo la presión 5» (rival) pero «presionando a 7» (los presionados).
  const antes: string[] = [];
  for (let j = i - 1; j >= i - 3 && j >= 0; j--) {
    const t = tokens[j]!;
    if (t.tipo !== "palabra") break;
    antes.push(t.texto);
  }
  if (antes.some((p) => RIVAL.test(p))) {
    return antes[0] === "a" || antes[0] === "al" ? "propio" : "rival";
  }
  return undefined;
}

function detectarSituacion(t: string): Situacion | undefined {
  if (/\brondo/.test(t)) return "rondo";
  if (/\b(posesion|mantener|conservar)\b/.test(t)) return "posesion";
  if (/\b(partido|partidillo)\b/.test(t)) return "partido";
  if (/\b(presionamos|presionar nosotros|mi equipo presiona|presion tras perdida)\b/.test(t)) {
    return "presion";
  }
  if (/\b(salida|sacar el balon|sacamos|construccion|inicio de juego)\b/.test(t)) return "salida";
  const nosPresionan = /\b(le|les|nos|me)\b(\s\w+){0,3}\s(presion|presionan|presionen|presionando)/;
  if (/\bpresion alta\b/.test(t) && !nosPresionan.test(t)) return "presion";
  if (/\b(finaliz\w*|ataque|atacantes|atacar|centros?|remate)\b/.test(t)) return "ataque";
  if (/\bpresion/.test(t)) return "salida";
  return undefined;
}

/** Interpreta la frase partiendo del plan actual (del que se conservan los colores). */
export function interpretar(texto: string, base: PlanAsistente, campo: Campo): Interpretacion {
  let t = normalizar(texto);
  let reconocido = false;

  let tipoCampo: "f7" | "f11" | undefined;
  t = t.replace(/\b(futbol ?(7|siete)|f7|futbol siete)\b/g, () => {
    tipoCampo = "f7";
    return " ";
  });
  t = t.replace(/\b(futbol ?(11|once)|f11)\b/g, () => {
    tipoCampo = "f11";
    return " ";
  });
  /** La frase con los números en letra, para buscar expresiones («los dos con portero»). */
  const frase = t;
  t = t.replace(/\b[a-z]+\b/g, (p) => NUMEROS[p] ?? p);
  const tokens = tokenizar(t);

  // Números de jugadores con su equipo.
  const cuentas: Partial<Record<Equipo, number>> = {};
  const indiceDe: Partial<Record<Equipo, number>> = {};
  const porteroExplicito: Partial<Record<Equipo, boolean>> = {};
  const sinAsignar: number[] = [];
  tokens.forEach((tok, i) => {
    if (tok.tipo !== "numero") return;
    if (tok.valor < 1 || tok.valor > MAX_JUGADORES + 1) return;
    if (UNIDADES.test(palabra(tokens[i + 1]))) return;
    const eq = equipoDelNumero(tokens, i);
    if (eq && cuentas[eq] === undefined) {
      cuentas[eq] = tok.valor;
      indiceDe[eq] = i;
    } else sinAsignar.push(i);
  });
  for (const i of sinAsignar) {
    const libre: Equipo | undefined =
      cuentas.propio === undefined ? "propio" : cuentas.rival === undefined ? "rival" : undefined;
    if (!libre) break;
    cuentas[libre] = (tokens[i] as { valor: number }).valor;
    indiceDe[libre] = i;
  }
  // «3 y portero», «4 + portero», «3 más portero».
  for (const eq of ["propio", "rival"] as const) {
    const i = indiceDe[eq];
    if (i === undefined) continue;
    for (let j = i + 1; j <= i + 4 && j < tokens.length; j++) {
      const tk = tokens[j]!;
      if (tk.tipo === "numero") break;
      if (tk.tipo === "palabra" && PORTERO.test(tk.texto)) {
        const previa = palabra(tokens[j - 1]);
        if (["y", "+", "mas", "con"].includes(previa)) porteroExplicito[eq] = true;
        if (previa === "sin") porteroExplicito[eq] = false;
        break;
      }
    }
  }

  // Sistemas («2-3-1»): del equipo cuyo número va justo antes, o del rival si se dice.
  const sistemas: Partial<Record<Equipo, number[]>> = {};
  const sistemaSinDueno: number[][] = [];
  tokens.forEach((tok, i) => {
    if (tok.tipo !== "sistema") return;
    let eq: Equipo | undefined;
    for (let j = i - 1; j >= i - 4 && j >= 0; j--) {
      const tk = tokens[j]!;
      if (
        tk.tipo === "palabra" &&
        /^(rival|rivales|contra|ellos|defienden|defiende)$/.test(tk.texto)
      ) {
        eq = "rival";
        break;
      }
      if (tk.tipo === "numero") {
        eq = indiceDe.propio === j ? "propio" : indiceDe.rival === j ? "rival" : undefined;
        break;
      }
    }
    if (eq && !sistemas[eq]) sistemas[eq] = tok.lineas;
    else sistemaSinDueno.push(tok.lineas);
  });
  for (const lineas of sistemaSinDueno) {
    if (!sistemas.propio) sistemas.propio = lineas;
    else if (!sistemas.rival) sistemas.rival = lineas;
  }

  const situacionDicha = detectarSituacion(frase);
  const hayEquipos =
    cuentas.propio !== undefined ||
    cuentas.rival !== undefined ||
    !!sistemas.propio ||
    !!sistemas.rival;
  const situacion = situacionDicha ?? base.situacion;
  const campoPlan = tipoCampo
    ? ({
        tipo: tipoCampo,
        largo: tipoCampo === "f11" ? 105 : 60,
        ancho: tipoCampo === "f11" ? 68 : 40,
      } as const)
    : campo;
  // Una frase con equipos o situación describe un ejercicio nuevo; si no, solo retoca el actual.
  const plan: PlanAsistente =
    situacionDicha || hayEquipos
      ? planPorDefecto(situacion, campoPlan, { propio: base.propio.color, rival: base.rival.color })
      : structuredClone(base);
  if (situacionDicha || hayEquipos || tipoCampo) reconocido = true;
  if (tipoCampo) plan.campo = tipoCampo;

  for (const eq of ["propio", "rival"] as const) {
    const e = plan[eq];
    const n = cuentas[eq];
    let lineas = sistemas[eq];
    const explicito = porteroExplicito[eq];
    if (lineas) {
      let suma = lineas.reduce((a, b) => a + b, 0);
      // «1-2-3-1»: el primer 1 es el portero si así salen las cuentas.
      if (
        lineas[0] === 1 &&
        lineas.length >= 3 &&
        (n !== undefined ? suma === n : suma === 7 || suma === 11)
      ) {
        lineas = lineas.slice(1);
        suma -= 1;
        e.portero = true;
      }
      if (suma >= 1 && suma <= MAX_JUGADORES) {
        e.jugadores = suma;
        e.sistema = lineas;
        if (n === suma + 1) e.portero = true;
        else if (n === suma) e.portero = false;
      }
    } else if (n !== undefined) {
      if (explicito !== undefined) {
        e.portero = explicito;
        e.jugadores = n;
      } else if (e.portero && n > 1) {
        // El número cuenta al portero («7 contra 7» = 6 de campo y portero).
        e.jugadores = n - 1;
      } else {
        e.jugadores = n;
      }
      e.sistema = null;
    }
    if (explicito !== undefined) e.portero = explicito;
    e.jugadores = Math.max(eq === "propio" ? 1 : 0, Math.min(MAX_JUGADORES, e.jugadores));
  }

  // Cómo defiende.
  if (/\b(pares|al hombre|hombre a hombre|individual|marcaje)\b/.test(frase)) {
    plan.defensa = "pares";
    reconocido = true;
  } else if (
    /\b(zona|zonal|bloque|en sistema)\b/.test(frase) ||
    (sistemas.rival && situacion !== "presion")
  ) {
    plan.defensa = "sistema";
    reconocido = true;
  }
  const bloque = /\bbloque (alto|medio|bajo)\b/.exec(frase)?.[1] as Bloque | undefined;
  if (bloque) plan.bloque = bloque;
  else if (/\b(repliegue|defensa baja)\b/.test(frase)) plan.bloque = "bajo";

  // Qué parte del campo.
  if (/\b(medio campo|mitad del campo|mitad de campo|media cancha|medio terreno)\b/.test(frase)) {
    plan.vista = "medio";
    reconocido = true;
  } else if (
    /\b(campo completo|todo el campo|campo entero|cancha completa|campo grande)\b/.test(frase)
  ) {
    plan.vista = "completo";
    reconocido = true;
  }

  if (/\bsin balon\b/.test(frase)) plan.balon = false;
  if (/\bsin porteros\b/.test(frase)) {
    plan.propio.portero = false;
    plan.rival.portero = false;
  } else if (/\b(con porteros|los dos con portero|ambos con portero)\b/.test(frase)) {
    plan.propio.portero = true;
    plan.rival.portero = true;
  }

  // Colores: el que va pegado a un número es de ese equipo; si no, por orden de aparición.
  const colores: { color: string; eq?: Equipo }[] = [];
  tokens.forEach((tok, i) => {
    if (tok.tipo !== "palabra") return;
    const color = colorDe(tok.texto);
    if (!color) return;
    let eq: Equipo | undefined;
    for (let j = i - 1; j >= i - 3 && j >= 0; j--) {
      if (tokens[j]!.tipo === "numero") {
        eq = indiceDe.propio === j ? "propio" : indiceDe.rival === j ? "rival" : undefined;
        break;
      }
    }
    colores.push({ color, eq });
  });
  for (const c of colores) {
    const eq = c.eq ?? (colores.indexOf(c) === 0 ? "propio" : "rival");
    plan[eq].color = c.color;
    reconocido = true;
  }
  if (plan.propio.color === plan.rival.color) {
    plan.rival.color = plan.propio.color === "#dc2626" ? "#1d4ed8" : "#dc2626";
  }

  return { plan, entendido: reconocido };
}
