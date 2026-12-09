import type { TipoEvento } from "../partidos/partido";
import type { EquipoVisto } from "./equipos";

/**
 * Del vídeo a jugadas: en cada fotograma analizado se sabe dónde están los jugadores (con su
 * equipo por el color) y, si se ve, el balón. Con eso se decide quién tiene el balón, se forman
 * tramos de posesión y salen pérdidas, recuperaciones, salidas de balón desde el portero, robos
 * rápidos y conducciones. Coordenadas normalizadas 0–1 del fotograma.
 */
export interface JugadorVisto {
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
  readonly equipo: EquipoVisto;
}

export interface Muestra {
  readonly t: number;
  readonly jugadores: readonly JugadorVisto[];
  readonly balon: { readonly x: number; readonly y: number } | null;
  /**
   * Donde apunta la cámara (la XbotGo sigue el balón): se usa cuando no se ve el balón, que en
   * planos abiertos es casi siempre.
   */
  readonly foco?: { readonly x: number; readonly y: number };
}

export type Lado = "nosotros" | "rival";

export interface Segmento {
  readonly lado: Lado;
  readonly desde: number;
  readonly hasta: number;
  /** Nuestro portero tuvo el balón al empezar (salida de balón). */
  readonly desdePortero: boolean;
  /** Un mismo jugador llevó el balón avanzando un buen rato. */
  readonly conduccion: boolean;
  /** Fracción de fotogramas del tramo en que se vio el balón. */
  readonly confianza: number;
}

export interface EventoDetectado {
  readonly t: number;
  readonly tipo: TipoEvento;
  readonly etiquetas: readonly string[];
  readonly confianza: number;
}

export const ETIQUETA_ROBO_RAPIDO = "robo antes de 3 s";
export const ETIQUETA_PRESION = "recuperación tras pérdida (≤ 6 s)";
export const ETIQUETA_CONDUCCION = "conducción";

const ladoDe = (j: JugadorVisto): Lado => (j.equipo === "rival" ? "rival" : "nosotros");

/**
 * Quién tiene el balón en un fotograma: el jugador más cercano al balón (por los pies). Si no
 * se ve el balón, mayoría de los 3 jugadores más cercanos al foco de la cámara.
 */
/** Lo que la IA puede ajustar aprendiendo de las revisiones de Darío. */
export interface AjustesPosesion {
  /** Huecos sin poseedor de hasta tantos s se rellenan si a los dos lados es el mismo equipo. */
  readonly hueco: number;
  /** Tramos de posesión más cortos que esto (s) se descartan. */
  readonly minimo: number;
  /** Distancia al foco de la cámara (fracción de la imagen) para contar a un jugador. */
  readonly radioFoco: number;
  /** Cuántos jugadores cercanos al foco votan. */
  readonly vecinos: number;
}

export const AJUSTES_POR_DEFECTO: AjustesPosesion = {
  hueco: 3,
  minimo: 0.75,
  radioFoco: 0.15,
  vecinos: 3,
};

export function poseedor(
  m: Muestra,
  pesos: Readonly<Record<Lado, number>> = { nosotros: 1, rival: 1 },
  ajustes: Pick<AjustesPosesion, "radioFoco" | "vecinos"> = AJUSTES_POR_DEFECTO,
): { lado: Lado | null; jugador: JugadorVisto | null } {
  const objetivo = m.balon ?? m.foco;
  if (!objetivo) return { lado: null, jugador: null };
  const cerca = m.jugadores
    .filter((j) => j.equipo !== "otro")
    .map((j) => ({ j, d: Math.hypot(j.x - objetivo.x, (j.y + j.alto / 2 - objetivo.y) * 0.8) }))
    .sort((a, b) => a.d - b.d);
  const mejor = cerca[0];
  if (!mejor) return { lado: null, jugador: null };
  if (m.balon) {
    if (mejor.d > Math.max(0.03, mejor.j.alto * 0.9)) return { lado: null, jugador: null };
    return { lado: ladoDe(mejor.j), jugador: mejor.j };
  }
  const vecinos = cerca.filter((c) => c.d <= ajustes.radioFoco).slice(0, ajustes.vecinos);
  if (!vecinos.length) return { lado: null, jugador: null };
  // Votos pesados: si un equipo se detecta peor (camiseta que se confunde con el fondo), cada
  // jugador suyo que sí se ve cuenta más.
  let votoN = 0;
  let votoR = 0;
  for (const c of vecinos) {
    if (ladoDe(c.j) === "nosotros") votoN += pesos.nosotros;
    else votoR += pesos.rival;
  }
  const lado: Lado =
    votoN > votoR * 1.05 ? "nosotros" : votoR > votoN * 1.05 ? "rival" : ladoDe(mejor.j);
  return { lado, jugador: vecinos.find((c) => ladoDe(c.j) === lado)!.j };
}

/**
 * Pesos para compensar que un equipo se detecte menos que el otro en todo el vídeo (en un
 * partido hay los mismos jugadores de cada lado). Acotados entre 0,5 y 2.
 */
export function pesosPorDeteccion(muestras: readonly Muestra[]): Record<Lado, number> {
  let n = 0;
  let r = 0;
  for (const m of muestras) {
    for (const j of m.jugadores) {
      if (j.equipo === "otro") continue;
      if (ladoDe(j) === "nosotros") n++;
      else r++;
    }
  }
  if (n === 0 || r === 0) return { nosotros: 1, rival: 1 };
  const acotar = (x: number) => Math.max(0.5, Math.min(2, x));
  const total = n + r;
  return { nosotros: acotar(total / (2 * n)), rival: acotar(total / (2 * r)) };
}

/**
 * Tramos de posesión: se rellenan los huecos sin balón de hasta `hueco` s si a los dos lados
 * tiene el balón el mismo equipo, se suaviza por mayoría y se descartan tramos de menos de
 * `minimo` s (fogonazos de detección).
 */
export function tramosDePosesion(
  muestras: readonly Muestra[],
  opciones: Partial<AjustesPosesion> = {},
): Segmento[] {
  const aj = { ...AJUSTES_POR_DEFECTO, ...opciones };
  const hueco = aj.hueco;
  const minimo = aj.minimo;
  const ms = [...muestras].sort((a, b) => a.t - b.t);
  const pesos = pesosPorDeteccion(ms);
  const pos = ms.map((m) => poseedor(m, pesos, aj));
  let lados: (Lado | null)[] = pos.map((p) => p.lado);

  // Rellenar huecos cortos con el mismo equipo a ambos lados.
  for (let i = 0; i < lados.length; i++) {
    if (lados[i] !== null) continue;
    let a = i - 1;
    while (a >= 0 && lados[a] === null) a--;
    let b = i;
    while (b < lados.length && lados[b] === null) b++;
    if (a >= 0 && b < lados.length && lados[a] === lados[b] && ms[b]!.t - ms[a]!.t <= hueco) {
      for (let j = a + 1; j < b; j++) lados[j] = lados[a]!;
    }
    i = b;
  }
  // Mayoría en ventana de 5 fotogramas.
  lados = lados.map((l, i) => {
    if (l === null) return null;
    const v = lados.slice(Math.max(0, i - 2), i + 3).filter((x): x is Lado => x !== null);
    const n = v.filter((x) => x === "nosotros").length;
    return n * 2 > v.length ? "nosotros" : n * 2 < v.length ? "rival" : l;
  });

  type Bruto = { lado: Lado; i0: number; i1: number };
  const brutos: Bruto[] = [];
  lados.forEach((l, i) => {
    if (l === null) return;
    const ultimo = brutos[brutos.length - 1];
    if (ultimo && ultimo.lado === l && ms[i]!.t - ms[ultimo.i1]!.t <= hueco) ultimo.i1 = i;
    else brutos.push({ lado: l, i0: i, i1: i });
  });
  // Quitar fogonazos y unir lo que queda del mismo equipo.
  const limpios: Bruto[] = [];
  for (const b of brutos) {
    const dur = ms[b.i1]!.t - ms[b.i0]!.t;
    if (dur < minimo) continue;
    const ultimo = limpios[limpios.length - 1];
    if (ultimo && ultimo.lado === b.lado) ultimo.i1 = b.i1;
    else limpios.push({ ...b });
  }

  return limpios.map((b) => {
    const tramo = ms.slice(b.i0, b.i1 + 1);
    const p = pos.slice(b.i0, b.i1 + 1);
    const t0 = tramo[0]!.t;
    const desdePortero = p.some(
      (x, k) => tramo[k]!.t - t0 <= 1.5 && x.jugador?.equipo === "portero",
    );
    // Conducción: el poseedor apenas «salta» entre fotogramas seguidos y avanza ≥ 0,1.
    let racha = 0;
    let inicio = 0;
    let conduccion = false;
    for (let k = 1; k < p.length; k++) {
      const a = p[k - 1]!.jugador;
      const c = p[k]!.jugador;
      const seguido = a && c && Math.hypot(a.x - c.x, a.y - c.y) < 0.06;
      if (seguido) {
        if (racha === 0) inicio = k - 1;
        racha++;
        const j0 = p[inicio]!.jugador!;
        if (tramo[k]!.t - tramo[inicio]!.t >= 2.5 && Math.hypot(c.x - j0.x, c.y - j0.y) >= 0.1) {
          conduccion = true;
        }
      } else racha = 0;
    }
    const conBalon = tramo.filter((m) => m.balon).length;
    return {
      lado: b.lado,
      desde: t0,
      hasta: tramo[tramo.length - 1]!.t,
      desdePortero,
      conduccion,
      confianza: Math.round((conBalon / tramo.length) * 100) / 100,
    };
  });
}

/** Jugadas a partir de los tramos de posesión. */
export function jugadasDeTramos(tramos: readonly Segmento[]): EventoDetectado[] {
  const ev: EventoDetectado[] = [];
  tramos.forEach((s, i) => {
    const previo = tramos[i - 1];
    ev.push({
      t: s.desde,
      tipo: s.lado === "nosotros" ? "posesionNuestra" : "posesionRival",
      etiquetas: [],
      confianza: s.confianza,
    });
    if (previo && previo.lado !== s.lado) {
      if (s.lado === "nosotros") {
        const etiquetas: string[] = [];
        if (previo.hasta - previo.desde < 3) etiquetas.push(ETIQUETA_ROBO_RAPIDO);
        const antes = tramos[i - 2];
        if (antes && antes.lado === "nosotros" && s.desde - previo.desde <= 6) {
          etiquetas.push(ETIQUETA_PRESION);
        }
        ev.push({ t: s.desde, tipo: "recuperacion", etiquetas, confianza: s.confianza });
      } else {
        ev.push({
          t: s.desde,
          tipo: "perdida",
          etiquetas: previo.conduccion ? ["tras conducción"] : [],
          confianza: s.confianza,
        });
      }
    }
    if (s.lado === "nosotros" && s.desdePortero) {
      ev.push({
        t: s.desde,
        tipo: "salidaBalon",
        etiquetas: s.conduccion ? [ETIQUETA_CONDUCCION] : [],
        confianza: s.confianza,
      });
    }
  });
  return ev;
}

/** Jugadas detectadas → eventos del partido (marcados como de la IA). */
export function eventosDeVision(
  partidoId: string,
  parte: 1 | 2,
  detectados: readonly EventoDetectado[],
  crear: (
    partidoId: string,
    parte: 1 | 2,
    t: number,
    tipo: TipoEvento,
  ) => {
    readonly id: string;
    readonly partidoId: string;
    readonly parte: 1 | 2;
    readonly t: number;
    readonly tipo: TipoEvento;
  },
) {
  return detectados.map((d) => ({
    ...crear(partidoId, parte, d.t, d.tipo),
    fuente: "ia" as const,
    ...(d.etiquetas.length ? { etiquetas: [...d.etiquetas] } : {}),
  }));
}
