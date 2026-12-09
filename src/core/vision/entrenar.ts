import type { Evento, TipoEvento } from "../partidos/partido";
import type { ModeloEquipos } from "./equipos";
import { interpretarParte, type VisionParte } from "./interpretar";
import { AJUSTES_POR_DEFECTO, type AjustesPosesion } from "./posesion";

/**
 * Entrenar a la IA con las revisiones de Darío: prueba muchas combinaciones de ajustes sobre lo
 * que ya vio (sin volver a mirar el vídeo) y se queda con la que más coincide con lo revisado.
 */

/** Tipos que la IA saca del vídeo (los que se pueden comparar con lo que marca Darío). */
export const TIPOS_IA: readonly TipoEvento[] = ["perdida", "recuperacion", "salidaBalon"];

/** Una jugada que Darío borró porque la IA se equivocó. */
export interface Descartada {
  readonly parte: 1 | 2;
  readonly t: number;
  readonly tipo: TipoEvento;
}

export interface Verdad {
  /** Las que están bien: jugadas de la IA confirmadas y las que marcó él (las que faltaban). */
  readonly buenas: readonly Pick<Evento, "parte" | "t" | "tipo">[];
  /** Las que la IA no debía haber sacado. */
  readonly malas: readonly Descartada[];
}

/** Lo revisado de un partido a partir de sus jugadas y de las descartadas. */
export function verdadDe(eventos: readonly Evento[], descartadas: readonly Descartada[]): Verdad {
  const buenas = eventos.filter(
    (e) => TIPOS_IA.includes(e.tipo) && (e.fuente !== "ia" || e.revision === "bien"),
  );
  return { buenas, malas: descartadas };
}

export function hayParaEntrenar(v: Verdad): boolean {
  return v.buenas.length + v.malas.length >= 3;
}

const coincide = (
  a: Pick<Evento, "parte" | "t" | "tipo">,
  b: Pick<Evento, "parte" | "t" | "tipo">,
) => a.parte === b.parte && a.tipo === b.tipo && Math.abs(a.t - b.t) <= 3;

export interface Puntuacion {
  readonly aciertos: number;
  readonly fallos: number;
  readonly total: number;
}

/** Aciertos = buenas que la IA saca; fallos = malas que vuelve a sacar. */
export function puntuar(ia: readonly Evento[], verdad: Verdad): Puntuacion {
  const sacadas = ia.filter((e) => TIPOS_IA.includes(e.tipo));
  const aciertos = verdad.buenas.filter((b) => sacadas.some((e) => coincide(e, b))).length;
  const fallos = verdad.malas.filter((m) => sacadas.some((e) => coincide(e, m))).length;
  return { aciertos, fallos, total: verdad.buenas.length + verdad.malas.length };
}

const nota = (p: Puntuacion) => p.aciertos - p.fallos;

/** Combinaciones que se prueban (225). */
export function combinaciones(): AjustesPosesion[] {
  const out: AjustesPosesion[] = [];
  for (const hueco of [1, 2, 3, 4, 5]) {
    for (const minimo of [0.5, 0.75, 1, 1.5, 2]) {
      for (const radioFoco of [0.1, 0.15, 0.22]) {
        for (const vecinos of [1, 3, 5]) out.push({ hueco, minimo, radioFoco, vecinos });
      }
    }
  }
  return out;
}

const distancia = (a: AjustesPosesion, b: AjustesPosesion) =>
  Math.abs(a.hueco - b.hueco) / 4 +
  Math.abs(a.minimo - b.minimo) / 1.5 +
  Math.abs(a.radioFoco - b.radioFoco) / 0.12 +
  Math.abs(a.vecinos - b.vecinos) / 4;

export interface ResultadoEntreno {
  readonly ajustes: AjustesPosesion;
  readonly antes: Puntuacion;
  readonly despues: Puntuacion;
}

/**
 * Busca los ajustes que mejor coinciden con lo revisado. A igualdad, los más parecidos a los
 * actuales (no cambiar por cambiar). `alProgreso` y `ceder` para no bloquear la pantalla.
 */
export async function entrenarAjustes(
  visiones: readonly Pick<VisionParte, "partidoId" | "parte" | "fotogramas">[],
  modelo: ModeloEquipos,
  verdad: Verdad,
  crear: (partidoId: string, parte: 1 | 2, t: number, tipo: TipoEvento) => Evento,
  actuales: AjustesPosesion = AJUSTES_POR_DEFECTO,
  opciones: { alProgreso?: (f: number) => void; ceder?: () => Promise<void> } = {},
): Promise<ResultadoEntreno> {
  const evaluar = (a: AjustesPosesion) =>
    puntuar(
      visiones.flatMap((v) => interpretarParte(v, modelo, crear, a).eventos),
      verdad,
    );
  const antes = evaluar(actuales);
  let mejor = { ajustes: actuales, p: antes };
  const todas = combinaciones();
  for (const [i, a] of todas.entries()) {
    const p = evaluar(a);
    const mejora = nota(p) > nota(mejor.p);
    const empata =
      nota(p) === nota(mejor.p) && distancia(a, actuales) < distancia(mejor.ajustes, actuales);
    if (mejora || empata) mejor = { ajustes: a, p };
    if (i % 15 === 0) {
      opciones.alProgreso?.(i / todas.length);
      await opciones.ceder?.();
    }
  }
  return { ajustes: mejor.ajustes, antes, despues: mejor.p };
}
