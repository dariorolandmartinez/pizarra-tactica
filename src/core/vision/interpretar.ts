import { rgbAHex, type RGB } from "./color";
import {
  aprenderEquipos,
  clasificarColor,
  ejemplosSuficientes,
  equiposConEjemplos,
  type Colores,
  type EjemploEquipo,
  type EquipoVisto,
  type ModeloEquipos,
} from "./equipos";
import {
  eventosDeVision,
  jugadasDeTramos,
  tramosDePosesion,
  type AjustesPosesion,
  type Muestra,
} from "./posesion";
import type { Evento, TipoEvento } from "../partidos/partido";
import { campoPorGiro, centroDelGiro } from "./giro";
import { equiposPorSeguimiento, fotogramasAjenos, seguirPersonas } from "./seguimiento";

/**
 * Lo que la IA vio en el vídeo de una parte (lo lento, se hace una vez y se guarda) y su
 * interpretación (equipos, posesión y jugadas), que se repite al instante cada vez que Darío le
 * enseña algo.
 */
export interface PersonaVista {
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
  /** Color de la camiseta con el balance de blancos (null si es muy pequeño o casi todo césped). */
  readonly color: RGB | null;
}

export interface FotogramaVisto {
  readonly t: number;
  readonly personas: readonly PersonaVista[];
  readonly balon: { readonly x: number; readonly y: number } | null;
  readonly foco: { readonly x: number; readonly y: number };
  /** Giro acumulado de la cámara (anchos de imagen; positivo = hacia la derecha). */
  readonly giro?: number;
  /**
   * Parte de la imagen que es césped según la prueba del color de camiseta (0–1). Ya no se usa:
   * el césped artificial a pleno sol salía como «flúor» y en el partido de Darío marcaba el 60 %
   * de las imágenes como «sin césped».
   */
  readonly cesped?: number;
  /** Parte de la imagen que es verde (césped, también a pleno sol), 0–1. Desde el 24-dic-2026. */
  readonly verde?: number;
}

/** Recorte de un jugador guardado para que Darío le diga a la IA de qué equipo es. */
export interface RecorteJugador {
  readonly id: string;
  readonly t: number;
  readonly color: RGB;
  readonly imagen: Blob;
}

export interface VisionParte {
  readonly id: string;
  readonly partidoId: string;
  readonly parte: 1 | 2;
  readonly duracion: number;
  readonly fotogramas: readonly FotogramaVisto[];
  readonly recortes: readonly RecorteJugador[];
}

/** Colores de camiseta vistos (como mucho unos 4000, repartidos). */
export function coloresVistos(partes: readonly Pick<VisionParte, "fotogramas">[]): RGB[] {
  const todos = partes.flatMap((v) =>
    v.fotogramas.flatMap((f) => f.personas.map((p) => p.color).filter((c): c is RGB => !!c)),
  );
  const salto = Math.max(1, Math.floor(todos.length / 4000));
  return todos.filter((_, i) => i % salto === 0);
}

/** Con ejemplos suficientes, equipos enseñados; si no, los adivina por los colores elegidos. */
export function modeloDeEquipos(
  partes: readonly Pick<VisionParte, "fotogramas">[],
  colores: Colores,
  ejemplos: readonly EjemploEquipo[] = [],
): ModeloEquipos {
  const vistos = coloresVistos(partes);
  return ejemplosSuficientes(ejemplos)
    ? equiposConEjemplos(vistos, ejemplos)
    : aprenderEquipos(vistos, colores);
}

export interface Interpretacion {
  readonly eventos: Evento[];
  readonly fotogramas: number;
  /** Parte de las imágenes que no eran nuestro partido (no cuentan). */
  readonly ajenos: number;
  readonly conBalon: number;
  readonly mediaJugadores: number;
  /** Fracción de las personas vistas que se asigna a cada equipo. */
  readonly reparto: Record<EquipoVisto, number>;
  /** Color medio con que se ve cada equipo en el vídeo. */
  readonly colorVisto: Partial<Record<EquipoVisto, string>>;
}

export function interpretarParte(
  vision: Pick<VisionParte, "partidoId" | "parte" | "fotogramas">,
  modelo: ModeloEquipos,
  crear: (partidoId: string, parte: 1 | 2, t: number, tipo: TipoEvento) => Evento,
  ajustes: Partial<AjustesPosesion> = {},
  /** Con la cámara en el centro: hacia dónde atacamos en esta parte (vista desde la cámara). */
  ataque?: "derecha" | "izquierda",
): Interpretacion {
  const sumas = new Map<EquipoVisto, [number, number, number, number]>();
  // Equipo imagen a imagen (null si no se ve el color)…
  const porImagen = vision.fotogramas.map((f) =>
    f.personas.map((p) => {
      if (!p.color) return null;
      const equipo = clasificarColor(p.color, modelo);
      const s = sumas.get(equipo) ?? [0, 0, 0, 0];
      sumas.set(equipo, [s[0] + p.color[0], s[1] + p.color[1], s[2] + p.color[2], s[3] + 1]);
      return equipo;
    }),
  );
  // …y por jugador seguido: cada pista vota su equipo.
  const equipos = equiposPorSeguimiento(seguirPersonas(vision.fotogramas), porImagen);
  // Las imágenes que no son nuestro partido no cuentan para la posesión.
  const ajenos = fotogramasAjenos(vision.fotogramas, equipos);
  const muestras: Muestra[] = vision.fotogramas.map((f, i) => ({
    t: f.t,
    balon: ajenos[i] ? null : f.balon,
    foco: f.foco,
    jugadores: ajenos[i]
      ? []
      : f.personas.map((p, j) => ({
          x: p.x,
          y: p.y,
          ancho: p.ancho,
          alto: p.alto,
          equipo: equipos[i]![j]!,
        })),
  }));
  const tramos = tramosDePosesion(muestras, ajustes);
  const sinCampo = eventosDeVision(
    vision.partidoId,
    vision.parte,
    jugadasDeTramos(tramos),
    crear,
  ) as Evento[];
  const eventos = ataque ? conCampoPorGiro(sinCampo, vision.fotogramas, ataque) : sinCampo;
  const todos = muestras.flatMap((m) => m.jugadores);
  const reparto: Record<EquipoVisto, number> = { nosotros: 0, rival: 0, portero: 0, otro: 0 };
  for (const j of todos) reparto[j.equipo] += 1 / (todos.length || 1);
  const colorVisto: Partial<Record<EquipoVisto, string>> = {};
  for (const [e, s] of sumas) {
    if (e !== "otro" && s[3] > 0) colorVisto[e] = rgbAHex([s[0] / s[3], s[1] / s[3], s[2] / s[3]]);
  }
  const n = vision.fotogramas.length || 1;
  return {
    eventos,
    fotogramas: vision.fotogramas.length,
    ajenos: ajenos.filter(Boolean).length / n,
    conBalon: vision.fotogramas.filter((f) => f.balon).length / n,
    mediaJugadores: vision.fotogramas.reduce((s, f) => s + f.personas.length, 0) / n,
    reparto,
    colorVisto,
  };
}

/**
 * Al volver a interpretar, las jugadas que siguen (mismo tipo, ±1,5 s) conservan su id, sus
 * etiquetas, su campo, su dorsal, su revisión y su clip recortado: lo que Darío ya les puso no se
 * pierde. Las confirmadas como buenas se quedan aunque la IA ya no las detecte.
 */
export function fusionarEventosIA(viejos: readonly Evento[], nuevos: readonly Evento[]): Evento[] {
  const usados = new Set<string>();
  const fusion = nuevos.map((n) => {
    const previo = viejos
      .filter(
        (v) =>
          v.fuente === "ia" &&
          !usados.has(v.id) &&
          v.parte === n.parte &&
          v.tipo === n.tipo &&
          Math.abs(v.t - n.t) <= 1.5,
      )
      .sort((a, b) => Math.abs(a.t - n.t) - Math.abs(b.t - n.t))[0];
    if (!previo) return n;
    usados.add(previo.id);
    const etiquetas = [...new Set([...(previo.etiquetas ?? []), ...(n.etiquetas ?? [])])];
    return {
      ...n,
      id: previo.id,
      ...(etiquetas.length ? { etiquetas } : {}),
      // El campo que puso Darío manda; el calculado por la IA se recalcula.
      ...(previo.zona && !previo.zonaAuto ? { zona: previo.zona, zonaAuto: undefined } : {}),
      ...(previo.dorsal !== undefined ? { dorsal: previo.dorsal } : {}),
      ...(previo.revision ? { revision: previo.revision } : {}),
    };
  });
  // Las que Darío confirmó como buenas no se pierden aunque la IA ya no las vea.
  const confirmadas = viejos.filter(
    (v) => v.fuente === "ia" && v.revision === "bien" && !usados.has(v.id),
  );
  return [...fusion, ...confirmadas].sort((a, b) => a.t - b.t);
}

/** Ejemplos (color + equipo) a partir de los recortes que Darío ha señalado. */
export function ejemplosDeEnsenanza(
  visiones: readonly Pick<VisionParte, "recortes">[],
  ensenanza: Readonly<Record<string, EquipoVisto>> | undefined,
): EjemploEquipo[] {
  if (!ensenanza) return [];
  const colores = new Map(visiones.flatMap((v) => v.recortes.map((r) => [r.id, r.color] as const)));
  return Object.entries(ensenanza).flatMap(([id, equipo]) => {
    const color = colores.get(id);
    return color ? [{ equipo, color }] : [];
  });
}

/** Pone el campo a las jugadas (no de posesión) según hacia dónde miraba la cámara. */
export function conCampoPorGiro(
  eventos: readonly Evento[],
  fotogramas: readonly FotogramaVisto[],
  ataque: "derecha" | "izquierda",
): Evento[] {
  const conGiro = fotogramas.filter((f) => f.giro !== undefined);
  const centro = centroDelGiro(conGiro.map((f) => f.giro!));
  if (centro === null) return [...eventos];
  return eventos.map((e) => {
    if (e.tipo.startsWith("posesion")) return e;
    let cerca = conGiro[0]!;
    for (const f of conGiro) if (Math.abs(f.t - e.t) < Math.abs(cerca.t - e.t)) cerca = f;
    return { ...e, zona: campoPorGiro(cerca.giro!, centro, ataque), zonaAuto: true as const };
  });
}
