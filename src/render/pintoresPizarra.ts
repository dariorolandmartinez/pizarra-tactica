import {
  direccionFinal,
  direccionInicial,
  muestrear,
  ondular,
  punta,
  recortarFinal,
  recortarInicio,
  type Trazo,
} from "@/core/geometry/flechas";
import type { Vec2 } from "@/core/geometry/vec";
import { ELEMENTOS, colorTextoSobre, tonoVisible } from "@/core/model/elementos";
import {
  puntasPorDefecto,
  type Elemento,
  type Flecha,
  type Puntas,
  type DibujoLibre,
  type Texto,
  type Zona,
} from "@/core/model/pizarra";
import type { Ctx2D } from "./pintores";

/**
 * Pintores de la pizarra editable (canvas 2D puro, en metros). Los usa Konva en pantalla y la
 * exportación a imagen, así que lo que se ve es lo que se exporta.
 */

const FUENTE = `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

/** Tamaño en metros del rectángulo que ocupa un elemento (centrado en su posición). */
export function cajaElemento(e: Elemento, factor: number): { ancho: number; alto: number } {
  const d = ELEMENTOS[e.tipo];
  return { ancho: d.ancho * factor * e.escala, alto: d.alto * factor * e.escala };
}

/** Grosor de línea en metros, nunca por debajo de `minPx` píxeles. */
function grosor(metros: number, pxPorMetro: number, minPx = 1.5): number {
  return Math.max(metros, minPx / pxPorMetro);
}

function oscurecer(hex: string, f: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) =>
    Math.round(v * (1 - f))
      .toString(16)
      .padStart(2, "0");
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

function sombra(ctx: Ctx2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fill();
}

/** Texto en píxeles (evita fuentes diminutas escaladas), centrado en (x, y) metros. */
function textoPx(
  ctx: Ctx2D,
  texto: string,
  x: number,
  y: number,
  tamM: number,
  pxPorMetro: number,
  relleno: string,
  contorno: string | null,
  peso = 700,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1 / pxPorMetro, 1 / pxPorMetro);
  const tam = Math.max(7, tamM * pxPorMetro);
  ctx.font = `${peso} ${tam.toFixed(1)}px ${FUENTE}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (contorno) {
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(2, tam * 0.18);
    ctx.strokeStyle = contorno;
    ctx.strokeText(texto, 0, tam * 0.05);
  }
  ctx.fillStyle = relleno;
  ctx.fillText(texto, 0, tam * 0.05);
  ctx.restore();
}

/**
 * Dibuja un elemento centrado en el origen actual del contexto. `perfil` (grados, en el sistema
 * del contexto) dibuja hacia dónde mira el jugador; null = sin perfil.
 */
export function pintarElemento(
  ctx: Ctx2D,
  e: Elemento,
  factor: number,
  pxPorMetro: number,
  perfil: number | null = null,
): void {
  const { ancho: w, alto: h } = cajaElemento(e, factor);
  switch (e.tipo) {
    case "jugador":
      return pintarJugador(ctx, e, w / 2, pxPorMetro, perfil);
    case "balon":
      return pintarBalon(ctx, w / 2, pxPorMetro);
    case "cono":
      return pintarCono(ctx, w, h, tonoVisible(e.color), pxPorMetro);
    case "pica":
      return pintarPica(ctx, w, h, tonoVisible(e.color), pxPorMetro);
    case "escalera":
      return pintarEscalera(ctx, w, h, tonoVisible(e.color), pxPorMetro);
    case "porteria":
    case "miniPorteria":
      return pintarPorteria(ctx, w, h, tonoVisible(e.color), pxPorMetro);
    case "valla":
      return pintarValla(ctx, w, h, tonoVisible(e.color), pxPorMetro);
    case "aro":
      return pintarAro(ctx, w / 2, tonoVisible(e.color), pxPorMetro);
    case "muneco":
      return pintarMuneco(ctx, w, h, tonoVisible(e.color), pxPorMetro);
  }
}

function pintarJugador(
  ctx: Ctx2D,
  e: Elemento,
  r: number,
  px: number,
  perfil: number | null,
): void {
  sombra(ctx, r * 0.1, r * 0.18, r, r);
  const color = tonoVisible(e.color);
  const claroFondo = colorTextoSobre(color) === "#111827";
  if (perfil !== null) {
    // Marca de perfil: una punta que sale de la ficha hacia donde mira el jugador.
    ctx.save();
    ctx.rotate((perfil * Math.PI) / 180);
    ctx.beginPath();
    ctx.moveTo(r * 1.6, 0);
    ctx.lineTo(r * 0.55, -r * 0.72);
    ctx.lineTo(r * 0.55, r * 0.72);
    ctx.closePath();
    ctx.fillStyle = claroFondo ? "#111827" : "#ffffff";
    ctx.fill();
    ctx.lineWidth = grosor(r * 0.08, px, 1);
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  const claro = claroFondo;
  ctx.lineWidth = grosor(r * 0.09, px);
  ctx.strokeStyle = claro ? "rgba(17,24,39,0.7)" : "rgba(255,255,255,0.92)";
  ctx.stroke();
  if (e.dorsal) {
    const tam = e.dorsal.length > 2 ? r * 0.8 : r * 1.05;
    textoPx(ctx, e.dorsal, 0, 0, tam, px, colorTextoSobre(color), null);
  }
  if (e.nombre) {
    textoPx(ctx, e.nombre, 0, r * 1.75, r * 0.75, px, "#ffffff", "rgba(0,0,0,0.75)", 600);
  }
}

function pintarBalon(ctx: Ctx2D, r: number, px: number): void {
  sombra(ctx, r * 0.12, r * 0.2, r, r);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = grosor(r * 0.14, px, 1);
  ctx.strokeStyle = "#111827";
  ctx.stroke();
  ctx.beginPath();
  const rp = r * 0.42;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
    if (i === 0) ctx.moveTo(Math.cos(a) * rp, Math.sin(a) * rp);
    else ctx.lineTo(Math.cos(a) * rp, Math.sin(a) * rp);
  }
  ctx.closePath();
  ctx.fillStyle = "#111827";
  ctx.fill();
}

function pintarCono(ctx: Ctx2D, w: number, h: number, color: string, px: number): void {
  const base = h * 0.14;
  sombra(ctx, w * 0.05, h / 2 - base * 0.3, w * 0.55, base * 0.7);
  // Cuerpo (vista lateral).
  ctx.beginPath();
  ctx.moveTo(-w * 0.08, -h / 2);
  ctx.lineTo(w * 0.08, -h / 2);
  ctx.lineTo(w * 0.36, h / 2 - base);
  ctx.lineTo(-w * 0.36, h / 2 - base);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = grosor(w * 0.03, px, 1);
  ctx.strokeStyle = oscurecer(color, 0.35);
  ctx.stroke();
  // Banda reflectante.
  ctx.beginPath();
  ctx.moveTo(-w * 0.17, -h * 0.08);
  ctx.lineTo(w * 0.17, -h * 0.08);
  ctx.lineTo(w * 0.23, h * 0.1);
  ctx.lineTo(-w * 0.23, h * 0.1);
  ctx.closePath();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fill();
  // Base.
  ctx.beginPath();
  ctx.roundRect(-w / 2, h / 2 - base, w, base, base * 0.3);
  ctx.fillStyle = oscurecer(color, 0.25);
  ctx.fill();
}

function pintarPica(ctx: Ctx2D, w: number, h: number, color: string, px: number): void {
  const base = h * 0.08;
  const palo = w * 0.38;
  sombra(ctx, w * 0.05, h / 2 - base * 0.3, w * 0.45, base * 0.7);
  ctx.beginPath();
  ctx.ellipse(0, h / 2 - base / 2, w / 2, base / 2, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#1f2937";
  ctx.fill();
  const alto = h - base;
  const bandas = 6;
  for (let i = 0; i < bandas; i++) {
    ctx.fillStyle = i % 2 === 0 ? color : "#ffffff";
    ctx.fillRect(-palo / 2, -h / 2 + (i * alto) / bandas, palo, alto / bandas + 0.001);
  }
  ctx.lineWidth = grosor(palo * 0.12, px, 1);
  ctx.strokeStyle = oscurecer(color, 0.4);
  ctx.strokeRect(-palo / 2, -h / 2, palo, alto);
}

function pintarEscalera(ctx: Ctx2D, w: number, h: number, color: string, px: number): void {
  const lw = grosor(h * 0.09, px);
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = lw * 1.8;
  const trazar = () => {
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2);
    ctx.lineTo(w / 2, -h / 2);
    ctx.moveTo(-w / 2, h / 2);
    ctx.lineTo(w / 2, h / 2);
    const peldanos = Math.max(2, Math.round(w / 0.85));
    for (let i = 0; i <= peldanos; i++) {
      const x = -w / 2 + (i * w) / peldanos;
      ctx.moveTo(x, -h / 2);
      ctx.lineTo(x, h / 2);
    }
    ctx.stroke();
  };
  trazar();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  trazar();
}

/** Portería vista desde arriba: la boca mira hacia +y (abajo) con rotación 0. */
function pintarPorteria(ctx: Ctx2D, w: number, h: number, color: string, px: number): void {
  const lw = grosor(Math.min(w, h) * 0.08, px);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fillRect(-w / 2, -h / 2, w, h);
  // Red.
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = grosor(lw * 0.25, px, 0.75);
  ctx.beginPath();
  const paso = Math.max(h / 4, 0.3);
  for (let x = -w / 2 + paso; x < w / 2; x += paso) {
    ctx.moveTo(x, -h / 2);
    ctx.lineTo(x, h / 2);
  }
  for (let y = -h / 2 + paso; y < h / 2; y += paso) {
    ctx.moveTo(-w / 2, y);
    ctx.lineTo(w / 2, y);
  }
  ctx.stroke();
  // Marco: laterales y fondo finos, larguero grueso en la boca.
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = lw * 0.6;
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2);
  ctx.lineTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  ctx.lineTo(w / 2, h / 2);
  ctx.stroke();
  ctx.lineWidth = lw * 1.4;
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2);
  ctx.lineTo(w / 2, h / 2);
  ctx.stroke();
  ctx.lineWidth = lw;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function pintarValla(ctx: Ctx2D, w: number, h: number, color: string, px: number): void {
  const lw = grosor(h * 0.22, px);
  ctx.lineCap = "round";
  const trazar = () => {
    ctx.beginPath();
    ctx.moveTo(-w / 2 + lw / 2, 0);
    ctx.lineTo(w / 2 - lw / 2, 0);
    ctx.moveTo(-w / 2 + lw / 2, -h / 2);
    ctx.lineTo(-w / 2 + lw / 2, h / 2);
    ctx.moveTo(w / 2 - lw / 2, -h / 2);
    ctx.lineTo(w / 2 - lw / 2, h / 2);
    ctx.stroke();
  };
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = lw * 1.6;
  trazar();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  trazar();
}

function pintarAro(ctx: Ctx2D, r: number, color: string, px: number): void {
  const lw = grosor(r * 0.16, px);
  ctx.beginPath();
  ctx.arc(0, 0, r - lw / 2, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = lw * 1.6;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function pintarMuneco(ctx: Ctx2D, w: number, h: number, color: string, px: number): void {
  const base = h * 0.07;
  const cabeza = w * 0.2;
  sombra(ctx, w * 0.05, h / 2 - base * 0.3, w * 0.5, base * 0.8);
  // Poste y base.
  ctx.fillStyle = "#374151";
  ctx.fillRect(-w * 0.05, h * 0.05, w * 0.1, h * 0.4);
  ctx.beginPath();
  ctx.ellipse(0, h / 2 - base / 2, w * 0.42, base / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cuerpo.
  const top = -h / 2 + cabeza * 2.1;
  ctx.beginPath();
  ctx.moveTo(-w / 2, top + w * 0.12);
  ctx.quadraticCurveTo(-w / 2, top, -w * 0.3, top);
  ctx.lineTo(w * 0.3, top);
  ctx.quadraticCurveTo(w / 2, top, w / 2, top + w * 0.12);
  ctx.lineTo(w * 0.32, h * 0.1);
  ctx.lineTo(-w * 0.32, h * 0.1);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = grosor(w * 0.04, px, 1);
  ctx.strokeStyle = oscurecer(color, 0.4);
  ctx.stroke();
  // Cabeza.
  ctx.beginPath();
  ctx.arc(0, -h / 2 + cabeza, cabeza, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
}

/** Estilo de una flecha según su tipo, en metros (escala con el campo). */
export function estiloFlecha(factor: number) {
  return {
    grosor: 0.34 * factor,
    largoPunta: 1.7 * factor,
    anchoPunta: 1.5 * factor,
    guion: [1.2 * factor, 0.85 * factor],
    amplitud: 0.55 * factor,
    onda: 2.3 * factor,
  };
}

type DatosFlecha = Trazo & { tipo: Flecha["tipo"]; puntas?: Puntas };

/** Si la flecha lleva punta al inicio y/o al final. */
export function puntasDe(f: DatosFlecha): { inicio: boolean; fin: boolean } {
  const p = f.puntas ?? puntasPorDefecto(f.tipo);
  return { inicio: p === "ambas", fin: p !== "ninguna" };
}

/** Polilínea que se traza para una flecha (sin las puntas). Sirve también para la zona táctil. */
export function puntosFlecha(f: DatosFlecha, factor: number) {
  const est = estiloFlecha(factor);
  const { inicio, fin } = puntasDe(f);
  let pts = muestrear(f, 40);
  if (fin) pts = recortarFinal(pts, est.largoPunta * 0.75);
  if (inicio) pts = recortarInicio(pts, est.largoPunta * 0.75);
  if (f.tipo === "conduccion") pts = ondular(pts, est.amplitud, est.onda);
  return pts;
}

function pintarPunta(ctx: Ctx2D, vertice: [Vec2, Vec2, Vec2], color: string, lw: number): void {
  const [v, a, b] = vertice;
  ctx.beginPath();
  ctx.moveTo(v.x, v.y);
  ctx.lineTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = lw * 0.5;
  ctx.stroke();
  ctx.fill();
}

export function pintarFlecha(
  ctx: Ctx2D,
  f: DatosFlecha & { color: string },
  factor: number,
  pxPorMetro: number,
): void {
  const est = estiloFlecha(factor);
  const pts = puntosFlecha(f, factor);
  if (pts.length < 2) return;
  const lw = grosor(est.grosor, pxPorMetro, 2);
  const discontinua = f.tipo === "desmarque" || f.tipo === "lineaDiscontinua";
  const trazar = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
    ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = discontinua ? "butt" : "round";
  ctx.lineJoin = "round";
  if (discontinua) ctx.setLineDash(est.guion);
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = lw * 1.9;
  trazar();
  ctx.strokeStyle = f.color;
  ctx.lineWidth = lw;
  trazar();
  ctx.setLineDash([]);
  const { inicio, fin } = puntasDe(f);
  if (fin)
    pintarPunta(
      ctx,
      punta(f.hasta, direccionFinal(f), est.largoPunta, est.anchoPunta),
      f.color,
      lw,
    );
  if (inicio) {
    pintarPunta(
      ctx,
      punta(f.desde, direccionInicial(f), est.largoPunta, est.anchoPunta),
      f.color,
      lw,
    );
  }
  ctx.restore();
}

function conAlfa(hex: string, alfa: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return `rgba(255,255,255,${alfa})`;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alfa})`;
}

/** Contorno de una zona centrada en el origen (rectángulo o elipse). */
export function trazarZona(ctx: Ctx2D, z: Pick<Zona, "forma" | "ancho" | "alto">): void {
  ctx.beginPath();
  if (z.forma === "elipse") ctx.ellipse(0, 0, z.ancho / 2, z.alto / 2, 0, 0, Math.PI * 2);
  else ctx.rect(-z.ancho / 2, -z.alto / 2, z.ancho, z.alto);
}

/** Dibuja una zona centrada en el origen actual (relleno suave y borde continuo o discontinuo). */
export function pintarZona(
  ctx: Ctx2D,
  z: Pick<Zona, "forma" | "ancho" | "alto" | "color" | "discontinua" | "relleno">,
  factor: number,
  pxPorMetro: number,
): void {
  const lw = grosor(0.26 * factor, pxPorMetro, 2);
  ctx.save();
  trazarZona(ctx, z);
  if (z.relleno) {
    ctx.fillStyle = conAlfa(z.color, 0.16);
    ctx.fill();
  }
  ctx.lineJoin = "round";
  ctx.lineCap = z.discontinua ? "butt" : "round";
  if (z.discontinua) ctx.setLineDash([1.3 * factor, 0.9 * factor]);
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = lw * 1.8;
  ctx.stroke();
  ctx.strokeStyle = z.color;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}

/** Grosor del lápiz en metros. */
export function grosorLapiz(d: Pick<DibujoLibre, "grosor">, factor: number): number {
  return 0.3 * factor * d.grosor;
}

/** Recorre un trazo a mano alzada suavizado (curvas por los puntos medios). */
export function trazarDibujo(ctx: Ctx2D, puntos: readonly Vec2[]): void {
  ctx.beginPath();
  const n = puntos.length;
  if (n === 0) return;
  ctx.moveTo(puntos[0]!.x, puntos[0]!.y);
  if (n < 3) {
    for (let i = 1; i < n; i++) ctx.lineTo(puntos[i]!.x, puntos[i]!.y);
    return;
  }
  for (let i = 1; i < n - 1; i++) {
    const a = puntos[i]!;
    const b = puntos[i + 1]!;
    ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  ctx.lineTo(puntos[n - 1]!.x, puntos[n - 1]!.y);
}

export function pintarDibujo(
  ctx: Ctx2D,
  d: Pick<DibujoLibre, "puntos" | "color" | "grosor">,
  factor: number,
  pxPorMetro: number,
): void {
  const lw = grosor(grosorLapiz(d, factor), pxPorMetro, 2);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  trazarDibujo(ctx, d.puntos);
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = lw * 1.8;
  ctx.stroke();
  ctx.strokeStyle = d.color;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}

/** Tamaño de letra base de los textos, en metros. */
export function tamanoTexto(t: Texto, factor: number): number {
  return 2.4 * factor * t.escala;
}

let medidor: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;

/** Caja en metros de un texto (varias líneas separadas por saltos de línea). */
export function cajaTexto(t: Texto, factor: number): { ancho: number; alto: number } {
  const tam = tamanoTexto(t, factor);
  const lineas = t.texto.split("\n");
  if (!medidor) {
    medidor =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(1, 1).getContext("2d")
        : typeof document !== "undefined"
          ? document.createElement("canvas").getContext("2d")
          : null;
  }
  let max = 0;
  for (const l of lineas) {
    if (medidor) {
      medidor.font = `700 100px ${FUENTE}`;
      max = Math.max(max, (medidor.measureText(l).width / 100) * tam);
    } else {
      max = Math.max(max, l.length * tam * 0.6);
    }
  }
  return { ancho: Math.max(tam, max + tam * 0.4), alto: lineas.length * tam * 1.25 + tam * 0.2 };
}

/** Dibuja un texto centrado en el origen actual. */
export function pintarTexto(ctx: Ctx2D, t: Texto, factor: number, pxPorMetro: number): void {
  const tam = tamanoTexto(t, factor);
  const lineas = t.texto.split("\n");
  const alto = lineas.length * tam * 1.25;
  lineas.forEach((l, i) => {
    const y = -alto / 2 + tam * 1.25 * (i + 0.5);
    textoPx(ctx, l, 0, y, tam, pxPorMetro, t.color, "rgba(0,0,0,0.7)");
  });
}
