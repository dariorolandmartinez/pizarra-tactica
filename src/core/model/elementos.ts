import type { Elemento, TipoElemento, TipoFlecha } from "./pizarra";

/** Cómo es cada tipo de elemento. Tamaños en metros para fútbol 11 (se escalan con el campo). */
export interface DefinicionElemento {
  readonly tipo: TipoElemento;
  readonly nombre: string;
  readonly ancho: number;
  readonly alto: number;
  /** true = se dibuja siempre derecho en pantalla aunque el campo esté en vertical. */
  readonly derecho: boolean;
  /** Orden de dibujo: el material de suelo debajo, después material alto, jugadores y balón. */
  readonly capa: 0 | 1 | 2 | 3;
  readonly girable: boolean;
  readonly color: string;
}

export const ELEMENTOS: Record<TipoElemento, DefinicionElemento> = {
  jugador: {
    tipo: "jugador",
    nombre: "Jugador",
    ancho: 3.2,
    alto: 3.2,
    derecho: true,
    capa: 2,
    girable: false,
    color: "#1d4ed8",
  },
  balon: {
    tipo: "balon",
    nombre: "Balón",
    ancho: 1.6,
    alto: 1.6,
    derecho: true,
    capa: 3,
    girable: false,
    color: "#ffffff",
  },
  cono: {
    tipo: "cono",
    nombre: "Cono",
    ancho: 1.8,
    alto: 1.8,
    derecho: true,
    capa: 1,
    girable: false,
    color: "#f97316",
  },
  pica: {
    tipo: "pica",
    nombre: "Pica",
    ancho: 0.9,
    alto: 3.6,
    derecho: true,
    capa: 1,
    girable: false,
    color: "#facc15",
  },
  escalera: {
    tipo: "escalera",
    nombre: "Escalera",
    ancho: 7,
    alto: 1.4,
    derecho: false,
    capa: 0,
    girable: true,
    color: "#facc15",
  },
  porteria: {
    tipo: "porteria",
    nombre: "Portería",
    ancho: 7.32,
    alto: 2.4,
    derecho: false,
    capa: 0,
    girable: true,
    color: "#ffffff",
  },
  miniPorteria: {
    tipo: "miniPorteria",
    nombre: "Mini portería",
    ancho: 3,
    alto: 1.4,
    derecho: false,
    capa: 0,
    girable: true,
    color: "#ffffff",
  },
  valla: {
    tipo: "valla",
    nombre: "Valla",
    ancho: 2,
    alto: 0.7,
    derecho: false,
    capa: 0,
    girable: true,
    color: "#ef4444",
  },
  aro: {
    tipo: "aro",
    nombre: "Aro",
    ancho: 1.6,
    alto: 1.6,
    derecho: false,
    capa: 0,
    girable: false,
    color: "#3b82f6",
  },
  muneco: {
    tipo: "muneco",
    nombre: "Muñeco",
    ancho: 1.8,
    alto: 3.4,
    derecho: true,
    capa: 1,
    girable: false,
    color: "#0ea5e9",
  },
};

/** Lo que ofrece la paleta «Añadir». */
export interface Preset {
  readonly id: string;
  readonly etiqueta: string;
  readonly tipo: TipoElemento;
  readonly color: string;
}

export const PRESETS_JUGADORES: readonly Preset[] = [
  { id: "azul", etiqueta: "Azul", tipo: "jugador", color: "#1d4ed8" },
  { id: "rojo", etiqueta: "Rojo", tipo: "jugador", color: "#dc2626" },
  { id: "comodin", etiqueta: "Comodín", tipo: "jugador", color: "#facc15" },
  { id: "portero", etiqueta: "Portero", tipo: "jugador", color: "#16a34a" },
  { id: "balon", etiqueta: "Balón", tipo: "balon", color: "#ffffff" },
];

export const PRESETS_MATERIAL: readonly Preset[] = (
  ["cono", "pica", "escalera", "porteria", "miniPorteria", "valla", "aro", "muneco"] as const
).map((tipo) => ({
  id: tipo,
  etiqueta: ELEMENTOS[tipo].nombre,
  tipo,
  color: ELEMENTOS[tipo].color,
}));

export function presetPorId(id: string): Preset | undefined {
  return [...PRESETS_JUGADORES, ...PRESETS_MATERIAL].find((p) => p.id === id);
}

/** Colores que ofrece el panel de edición. */
export const PALETA = [
  "#1d4ed8",
  "#0ea5e9",
  "#dc2626",
  "#f97316",
  "#facc15",
  "#16a34a",
  "#a855f7",
  "#ec4899",
  "#111827",
  "#ffffff",
] as const;

function canal(hex: string, i: number): number {
  const v = parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** Texto oscuro sobre colores claros y blanco sobre colores oscuros (contraste WCAG). */
/**
 * Tono con que se pinta un color de la paleta: algo más profundo y menos chillón (aspecto
 * profesional, Darío 9-dic-2026). Se aplica al dibujar; lo guardado sigue con el color original.
 */
const TONOS: Readonly<Record<string, string>> = {
  "#1d4ed8": "#2a4c9f",
  "#3b82f6": "#3a68b8",
  "#0ea5e9": "#2f86b8",
  "#dc2626": "#b3262e",
  "#ef4444": "#c03a40",
  "#f97316": "#cf632b",
  "#facc15": "#ddb22a",
  "#16a34a": "#24804b",
  "#a855f7": "#7d53c2",
  "#ec4899": "#bd4b80",
  "#111827": "#1b2029",
  "#ffffff": "#f2f3f5",
};

export function tonoVisible(hex: string): string {
  return TONOS[hex.toLowerCase()] ?? hex;
}

export function colorTextoSobre(hex: string): "#111827" | "#ffffff" {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#ffffff";
  const l = 0.2126 * canal(hex, 0) + 0.7152 * canal(hex, 1) + 0.0722 * canal(hex, 2);
  // Contraste con blanco (1.05/(l+0.05)) frente a contraste con casi negro ((l+0.05)/0.06).
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.0592 ? "#ffffff" : "#111827";
}

/** El dorsal libre más bajo entre los jugadores del mismo color. */
export function siguienteDorsal(elementos: readonly Elemento[], color: string): string {
  const usados = new Set(
    elementos
      .filter((e) => e.tipo === "jugador" && e.color.toLowerCase() === color.toLowerCase())
      .map((e) => Number(e.dorsal))
      .filter((n) => Number.isInteger(n) && n > 0),
  );
  let n = 1;
  while (usados.has(n)) n += 1;
  return String(n);
}

export function capaDe(e: Elemento): number {
  return ELEMENTOS[e.tipo].capa;
}

/** Elementos en orden de dibujo: por capa y, dentro de cada capa, por orden de creación. */
export function enOrdenDeDibujo<T extends Elemento>(elementos: readonly T[]): T[] {
  return elementos
    .map((e, i) => ({ e, i }))
    .sort((a, b) => capaDe(a.e) - capaDe(b.e) || a.i - b.i)
    .map(({ e }) => e);
}

/** Color inicial de cada tipo de flecha (el desmarque en amarillo para distinguirlo). */
export const COLOR_FLECHA: Record<TipoFlecha, string> = {
  pase: "#ffffff",
  desmarque: "#facc15",
  conduccion: "#ffffff",
  linea: "#ffffff",
  lineaDiscontinua: "#ffffff",
};
