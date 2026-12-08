import { clamp, type Vec2 } from "./vec";

/** Dimensiones del terreno de juego en metros (largo = entre porterías). */
export interface DimensionesCampo {
  readonly largo: number;
  readonly ancho: number;
}

export const CAMPO_F11: DimensionesCampo = { largo: 105, ancho: 68 };

/** Medidas de las marcas del campo (metros). */
export interface MedidasCampo {
  readonly radioCirculoCentral: number;
  readonly areaGrandeFondo: number;
  readonly areaGrandeAncho: number;
  readonly areaPequenaFondo: number;
  readonly areaPequenaAncho: number;
  readonly distanciaPenalti: number;
  readonly radioCorner: number;
  readonly porteriaAncho: number;
  readonly porteriaFondo: number;
  readonly grosorLinea: number;
}

/** Fútbol 11 (medidas reglamentarias). */
export const MEDIDAS: MedidasCampo = {
  radioCirculoCentral: 9.15,
  areaGrandeFondo: 16.5,
  areaGrandeAncho: 40.32,
  areaPequenaFondo: 5.5,
  areaPequenaAncho: 18.32,
  distanciaPenalti: 11,
  radioCorner: 1,
  porteriaAncho: 7.32,
  porteriaFondo: 2,
  grosorLinea: 0.12,
};

/** Fútbol 7 (medidas habituales en España; varían según la federación). */
export const MEDIDAS_F7: MedidasCampo = {
  radioCirculoCentral: 6,
  areaGrandeFondo: 12,
  areaGrandeAncho: 26,
  areaPequenaFondo: 5,
  areaPequenaAncho: 12,
  distanciaPenalti: 9,
  radioCorner: 0.8,
  porteriaAncho: 6,
  porteriaFondo: 1.5,
  grosorLinea: 0.1,
};

export type PrimitivaCampo =
  | {
      readonly tipo: "rect";
      readonly x: number;
      readonly y: number;
      readonly ancho: number;
      readonly alto: number;
    }
  | {
      readonly tipo: "linea";
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
    }
  | { readonly tipo: "circulo"; readonly cx: number; readonly cy: number; readonly r: number }
  | {
      readonly tipo: "arco";
      readonly cx: number;
      readonly cy: number;
      readonly r: number;
      /** Ángulos en radianes, sentido horario con el eje y hacia abajo (como canvas). */
      readonly desde: number;
      readonly hasta: number;
    }
  | { readonly tipo: "punto"; readonly cx: number; readonly cy: number; readonly r: number }
  | {
      readonly tipo: "porteria";
      readonly x: number;
      readonly y: number;
      readonly ancho: number;
      readonly alto: number;
    };

/**
 * Marcas del campo como primitivas geométricas en metros. No sabe nada de píxeles:
 * el mismo resultado sirve para pantalla y para exportar vídeo.
 */
export function lineasDelCampo(d: DimensionesCampo, m: MedidasCampo = MEDIDAS): PrimitivaCampo[] {
  const { largo: L, ancho: W } = d;
  const cy = W / 2;
  const prims: PrimitivaCampo[] = [];

  prims.push({ tipo: "rect", x: 0, y: 0, ancho: L, alto: W });
  prims.push({ tipo: "linea", x1: L / 2, y1: 0, x2: L / 2, y2: W });
  prims.push({ tipo: "circulo", cx: L / 2, cy, r: m.radioCirculoCentral });
  prims.push({ tipo: "punto", cx: L / 2, cy, r: 0.25 });

  // Ángulo en el que el arco del penalti corta la línea del área grande.
  const cos = (m.areaGrandeFondo - m.distanciaPenalti) / m.radioCirculoCentral;
  const theta = Math.acos(clamp(cos, -1, 1));

  for (const lado of [0, 1] as const) {
    const fondo = lado === 0 ? 0 : L;
    const dir = lado === 0 ? 1 : -1;
    const xGrande = lado === 0 ? 0 : L - m.areaGrandeFondo;
    const xPequena = lado === 0 ? 0 : L - m.areaPequenaFondo;
    prims.push({
      tipo: "rect",
      x: xGrande,
      y: cy - m.areaGrandeAncho / 2,
      ancho: m.areaGrandeFondo,
      alto: m.areaGrandeAncho,
    });
    prims.push({
      tipo: "rect",
      x: xPequena,
      y: cy - m.areaPequenaAncho / 2,
      ancho: m.areaPequenaFondo,
      alto: m.areaPequenaAncho,
    });
    const xPenalti = fondo + dir * m.distanciaPenalti;
    prims.push({ tipo: "punto", cx: xPenalti, cy, r: 0.25 });
    const base = lado === 0 ? 0 : Math.PI;
    prims.push({
      tipo: "arco",
      cx: xPenalti,
      cy,
      r: m.radioCirculoCentral,
      desde: base - theta,
      hasta: base + theta,
    });
    prims.push({
      tipo: "porteria",
      x: lado === 0 ? -m.porteriaFondo : L,
      y: cy - m.porteriaAncho / 2,
      ancho: m.porteriaFondo,
      alto: m.porteriaAncho,
    });
  }

  const r = m.radioCorner;
  prims.push({ tipo: "arco", cx: 0, cy: 0, r, desde: 0, hasta: Math.PI / 2 });
  prims.push({ tipo: "arco", cx: L, cy: 0, r, desde: Math.PI / 2, hasta: Math.PI });
  prims.push({ tipo: "arco", cx: L, cy: W, r, desde: Math.PI, hasta: (3 * Math.PI) / 2 });
  prims.push({ tipo: "arco", cx: 0, cy: W, r, desde: (3 * Math.PI) / 2, hasta: 2 * Math.PI });

  return prims;
}

/** Transformación de metros a píxeles: px = desplazamiento + metros · escala. */
export interface Camara {
  readonly escala: number;
  readonly x: number;
  readonly y: number;
}

export interface Margenes {
  readonly arriba: number;
  readonly abajo: number;
  readonly izquierda: number;
  readonly derecha: number;
}

const SIN_MARGENES: Margenes = { arriba: 0, abajo: 0, izquierda: 0, derecha: 0 };

/**
 * Cámara que encaja el campo completo (más un borde en metros) en un rectángulo de píxeles,
 * centrado y respetando las zonas reservadas a la interfaz.
 */
export function camaraAjustada(
  anchoPx: number,
  altoPx: number,
  dims: DimensionesCampo,
  bordeMetros: number,
  reservado: Margenes = SIN_MARGENES,
): Camara {
  const anchoUtil = Math.max(1, anchoPx - reservado.izquierda - reservado.derecha);
  const altoUtil = Math.max(1, altoPx - reservado.arriba - reservado.abajo);
  const escala = Math.min(
    anchoUtil / (dims.largo + 2 * bordeMetros),
    altoUtil / (dims.ancho + 2 * bordeMetros),
  );
  return {
    escala,
    x: reservado.izquierda + (anchoUtil - dims.largo * escala) / 2,
    y: reservado.arriba + (altoUtil - dims.ancho * escala) / 2,
  };
}

export function metrosAPantalla(c: Camara, p: Vec2): Vec2 {
  return { x: c.x + p.x * c.escala, y: c.y + p.y * c.escala };
}

export function pantallaAMetros(c: Camara, p: Vec2): Vec2 {
  return { x: (p.x - c.x) / c.escala, y: (p.y - c.y) / c.escala };
}

/** Mantiene un punto dentro del campo más un borde exterior (para no perder fichas). */
export function limitarAlCampo(p: Vec2, dims: DimensionesCampo, borde: number): Vec2 {
  return {
    x: clamp(p.x, -borde, dims.largo + borde),
    y: clamp(p.y, -borde, dims.ancho + borde),
  };
}
