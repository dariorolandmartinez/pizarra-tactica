import {
  lineasDelCampo,
  MEDIDAS,
  type DimensionesCampo,
  type MedidasCampo,
} from "@/core/geometry/campo";
import type { Ficha, FichaJugador } from "@/core/model/prototipo";

/**
 * Pintores de canvas 2D puros (sin React ni Konva). Dibujan en metros: quien llama ya ha
 * aplicado la transformación de cámara. Los usan tanto la pantalla (vía Konva) como la
 * exportación a vídeo, para que lo que se ve sea lo que se exporta.
 */
export type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const RADIO_JUGADOR_M = 1.6;
export const RADIO_BALON_M = 0.75;
/** Diámetro mínimo en píxeles de la zona táctil de una ficha (objetivo de 44 px o más). */
export const OBJETIVO_TACTIL_PX = 48;

/** Césped «sobrio» (Darío, 9-dic-2026): verde apagado, franjas suaves, líneas nítidas. */
export const COLORES = {
  exterior: "#23432f",
  cesped: "#2c5a3b",
  franja: "#295436",
  linea: "rgba(255,255,255,0.86)",
  red: "rgba(255,255,255,0.18)",
} as const;

interface ColoresFicha {
  readonly relleno: string;
  readonly borde: string;
  readonly texto: string;
}

const EQUIPOS: Record<FichaJugador["equipo"], { campo: ColoresFicha; portero: ColoresFicha }> = {
  local: {
    campo: { relleno: "#1d4ed8", borde: "#ffffff", texto: "#ffffff" },
    portero: { relleno: "#facc15", borde: "#1f2937", texto: "#111827" },
  },
  visitante: {
    campo: { relleno: "#dc2626", borde: "#ffffff", texto: "#ffffff" },
    portero: { relleno: "#111827", borde: "#f9fafb", texto: "#f9fafb" },
  },
};

const NUM_FRANJAS = 18;

export interface OpcionesCampo {
  /** Medidas de las marcas (F11 por defecto). */
  readonly medidas?: MedidasCampo;
  /** false = solo el contorno (espacio libre). */
  readonly marcas?: boolean;
  /** false = ni siquiera el contorno (césped liso). */
  readonly contorno?: boolean;
}

/** Fondo, franjas de césped, líneas y porterías. */
export function pintarCampo(
  ctx: Ctx2D,
  dims: DimensionesCampo,
  pxPorMetro: number,
  bordeM: number,
  opciones: OpcionesCampo = {},
): void {
  const medidas = opciones.medidas ?? MEDIDAS;
  const marcas = opciones.marcas ?? true;
  const { largo: L, ancho: W } = dims;
  ctx.fillStyle = COLORES.exterior;
  ctx.fillRect(-bordeM, -bordeM, L + 2 * bordeM, W + 2 * bordeM);

  ctx.fillStyle = COLORES.cesped;
  ctx.fillRect(0, 0, L, W);
  ctx.fillStyle = COLORES.franja;
  // Franjas de unos 5-6 m, en número par para que ambos lados queden iguales.
  const numFranjas = Math.max(2, 2 * Math.round(L / (2 * (105 / NUM_FRANJAS))));
  const anchoFranja = L / numFranjas;
  for (let i = 1; i < numFranjas; i += 2) {
    ctx.fillRect(i * anchoFranja, 0, anchoFranja, W);
  }

  // Grosor real (10-12 cm), pero nunca por debajo de 1,5 px para que se vea nítido.
  const grosor = Math.max(medidas.grosorLinea, 1.5 / pxPorMetro);
  ctx.strokeStyle = COLORES.linea;
  ctx.fillStyle = COLORES.linea;
  ctx.lineWidth = grosor;
  ctx.lineJoin = "miter";

  const primitivas = marcas
    ? lineasDelCampo(dims, medidas)
    : opciones.contorno === false
      ? []
      : lineasDelCampo(dims, medidas).slice(0, 1); // solo el rectángulo exterior
  for (const p of primitivas) {
    ctx.beginPath();
    switch (p.tipo) {
      case "rect":
        ctx.rect(p.x, p.y, p.ancho, p.alto);
        ctx.stroke();
        break;
      case "linea":
        ctx.moveTo(p.x1, p.y1);
        ctx.lineTo(p.x2, p.y2);
        ctx.stroke();
        break;
      case "circulo":
        ctx.arc(p.cx, p.cy, p.r, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case "arco":
        ctx.arc(p.cx, p.cy, p.r, p.desde, p.hasta);
        ctx.stroke();
        break;
      case "punto":
        ctx.arc(p.cx, p.cy, Math.max(p.r, grosor), 0, Math.PI * 2);
        ctx.fill();
        break;
      case "porteria":
        ctx.fillStyle = COLORES.red;
        ctx.fillRect(p.x, p.y, p.ancho, p.alto);
        ctx.fillStyle = COLORES.linea;
        ctx.rect(p.x, p.y, p.ancho, p.alto);
        ctx.stroke();
        break;
    }
  }
}

function coloresDe(f: FichaJugador): ColoresFicha {
  const eq = EQUIPOS[f.equipo];
  return f.portero ? eq.portero : eq.campo;
}

/** Radio dibujado de una ficha, en metros. */
export function radioFicha(f: Ficha): number {
  return f.tipo === "balon" ? RADIO_BALON_M : RADIO_JUGADOR_M;
}

/** Radio de la zona táctil en metros: el dibujado o el mínimo táctil, el mayor. */
export function radioTactil(f: Ficha, pxPorMetro: number): number {
  return Math.max(radioFicha(f), OBJETIVO_TACTIL_PX / 2 / pxPorMetro);
}

/** Dibuja una ficha centrada en el origen actual del contexto. */
export function pintarFicha(ctx: Ctx2D, f: Ficha, pxPorMetro: number): void {
  if (f.tipo === "balon") {
    pintarBalon(ctx);
    return;
  }
  const r = RADIO_JUGADOR_M;
  const c = coloresDe(f);

  // Sombra suave desplazada.
  ctx.beginPath();
  ctx.arc(0.18, 0.28, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = c.relleno;
  ctx.fill();
  ctx.lineWidth = Math.max(0.2, 1.5 / pxPorMetro);
  ctx.strokeStyle = c.borde;
  ctx.stroke();

  // El texto se dibuja en píxeles para evitar tamaños de fuente diminutos escalados.
  ctx.save();
  ctx.scale(1 / pxPorMetro, 1 / pxPorMetro);
  const tam = Math.max(8, r * 1.15 * pxPorMetro);
  ctx.font = `700 ${tam.toFixed(1)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = c.texto;
  ctx.fillText(String(f.dorsal), 0, tam * 0.06);
  ctx.restore();
}

function pintarBalon(ctx: Ctx2D): void {
  const r = RADIO_BALON_M;
  ctx.beginPath();
  ctx.arc(0.1, 0.16, r, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = r * 0.14;
  ctx.strokeStyle = "#111827";
  ctx.stroke();

  // Pentágono central.
  ctx.beginPath();
  const rp = r * 0.42;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    const x = Math.cos(a) * rp;
    const y = Math.sin(a) * rp;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = "#111827";
  ctx.fill();
}
