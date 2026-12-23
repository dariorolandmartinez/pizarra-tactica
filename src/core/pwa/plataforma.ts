/** Saber en qué aparato y cómo se ha abierto la app (sin depender del navegador: se le pasan los datos). */

export interface DatosNavegador {
  readonly userAgent: string;
  readonly plataforma: string;
  readonly toques: number;
  /** La app se abrió instalada (pantalla completa), no en una pestaña del navegador. */
  readonly instalada: boolean;
}

/** iPhone o iPad (el iPad moderno dice ser un Mac, pero tiene pantalla táctil). */
export function esIOS(d: Pick<DatosNavegador, "userAgent" | "plataforma" | "toques">): boolean {
  return /iPhone|iPad|iPod/.test(d.userAgent) || (d.plataforma === "MacIntel" && d.toques > 1);
}

export type AvisoIOS =
  /** En Safari con cosas guardadas: hacer una copia antes de instalarla. */
  | "copia-antes-de-instalar"
  /** En la app instalada y vacía: lo de Safari no se ve aquí; cargar la copia. */
  | "cargar-copia"
  | null;

/**
 * En iPhone/iPad la app instalada en la pantalla de inicio guarda sus datos aparte de Safari:
 * no ve lo que se guardó en la web, y al revés. Qué aviso toca enseñar.
 */
export function avisoIOS(d: DatosNavegador, tieneDatos: boolean): AvisoIOS {
  if (!esIOS(d)) return null;
  if (d.instalada) return tieneDatos ? null : "cargar-copia";
  return tieneDatos ? "copia-antes-de-instalar" : null;
}
