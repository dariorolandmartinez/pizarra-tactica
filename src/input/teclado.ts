/** Atajos de teclado del editor (portátil). Función pura: se prueba sin DOM. */
export type AccionTeclado =
  | { readonly tipo: "deshacer" }
  | { readonly tipo: "rehacer" }
  | { readonly tipo: "borrar" }
  | { readonly tipo: "duplicar" }
  | { readonly tipo: "escape" }
  | { readonly tipo: "mover" }
  | { readonly tipo: "reproducir" }
  | { readonly tipo: "empujar"; readonly dx: number; readonly dy: number };

export interface Tecla {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey?: boolean;
}

const FLECHAS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

export function accionDeTecla(e: Tecla): AccionTeclado | null {
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (mod && k === "z") return e.shiftKey ? { tipo: "rehacer" } : { tipo: "deshacer" };
  if (mod && k === "y") return { tipo: "rehacer" };
  if (mod && k === "d") return { tipo: "duplicar" };
  if (mod || e.altKey) return null;
  if (e.key === "Delete" || e.key === "Backspace") return { tipo: "borrar" };
  if (e.key === "Escape") return { tipo: "escape" };
  if (k === "v") return { tipo: "mover" };
  if (e.key === " ") return { tipo: "reproducir" };
  const f = FLECHAS[e.key];
  if (f) {
    const paso = e.shiftKey ? 5 : 1;
    return { tipo: "empujar", dx: f[0] * paso, dy: f[1] * paso };
  }
  return null;
}

/** Convierte un empujón en pantalla a metros según la orientación del campo. */
export function empujonEnMetros(
  dx: number,
  dy: number,
  vertical: boolean,
  metrosPorPaso: number,
): { x: number; y: number } {
  return vertical
    ? { x: -dy * metrosPorPaso, y: dx * metrosPorPaso }
    : { x: dx * metrosPorPaso, y: dy * metrosPorPaso };
}
