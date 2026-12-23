import { tonoVisible } from "@/core/model/elementos";
import type { CapasCalculadas } from "@/core/tacticas/capas";
import type { Ctx2D } from "./pintores";

const FUENTE = `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

function conAlfa(hex: string, alfa: number): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alfa})`;
}

function trazar(ctx: Ctx2D, puntos: readonly { x: number; y: number }[]): void {
  ctx.beginPath();
  puntos.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

/**
 * Capas tácticas (debajo de flechas y jugadores): espacios de cada jugador, carriles, bloque de
 * cada equipo y línea del último defensor. El contexto ya está en metros.
 */
export function pintarCapas(
  ctx: Ctx2D,
  c: CapasCalculadas,
  pxPorMetro: number,
  campo: { largo: number; ancho: number },
): void {
  const px = (n: number) => n / pxPorMetro;
  ctx.save();
  for (const celda of c.celdas) {
    trazar(ctx, celda.poligono);
    ctx.fillStyle = conAlfa(tonoVisible(celda.color), 0.2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = px(1.2);
    ctx.stroke();
  }
  if (c.carriles.length) {
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = px(1.5);
    ctx.setLineDash([px(10), px(7)]);
    for (const y of c.carriles) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(campo.largo, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  for (const b of c.bloques) {
    trazar(ctx, b.contorno);
    ctx.fillStyle = conAlfa(tonoVisible(b.color), 0.16);
    ctx.fill();
    ctx.strokeStyle = conAlfa(tonoVisible(b.color), 0.95);
    ctx.lineWidth = px(2.5);
    ctx.lineJoin = "round";
    ctx.stroke();
  }
  for (const l of c.lineas) {
    ctx.strokeStyle = conAlfa(tonoVisible(l.color), 1);
    ctx.lineWidth = px(3);
    ctx.setLineDash([px(12), px(8)]);
    ctx.beginPath();
    ctx.moveTo(l.x, 0);
    ctx.lineTo(l.x, campo.ancho);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** Etiqueta en una «pastilla» oscura, siempre derecha en pantalla. */
function etiqueta(
  ctx: Ctx2D,
  texto: string,
  x: number,
  y: number,
  color: string,
  pxPorMetro: number,
  giro: number,
  factor: number,
): void {
  const tam = Math.max(11, 1.4 * factor * pxPorMetro);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((giro * Math.PI) / 180);
  ctx.scale(1 / pxPorMetro, 1 / pxPorMetro);
  ctx.font = `700 ${tam.toFixed(1)}px ${FUENTE}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const w = ctx.measureText(texto).width + tam * 0.9;
  const h = tam * 1.6;
  ctx.fillStyle = "rgba(10,12,16,0.78)";
  ctx.beginPath();
  if ("roundRect" in ctx) ctx.roundRect(-w / 2, -h / 2, w, h, h / 2);
  else (ctx as Ctx2D).rect(-w / 2, -h / 2, w, h);
  ctx.fill();
  ctx.strokeStyle = conAlfa(tonoVisible(color), 0.9);
  ctx.lineWidth = Math.max(1, tam * 0.1);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(texto, 0, 0);
  ctx.restore();
}

/** Medidas del bloque y «Último defensor» (encima de los jugadores para que se lean). */
export function pintarEtiquetasCapas(
  ctx: Ctx2D,
  c: CapasCalculadas,
  pxPorMetro: number,
  giroTexto: number,
  campo: { largo: number; ancho: number },
  factor: number,
): void {
  for (const b of c.bloques) {
    // Debajo del bloque (a lo ancho del campo), para no tapar a los jugadores de dentro.
    const ys = b.contorno.map((p) => p.y);
    const abajo = Math.max(...ys) + 2.2 * factor;
    const y = abajo < campo.ancho - 1 ? abajo : Math.min(...ys) - 2.2 * factor;
    etiqueta(
      ctx,
      `Ancho ${Math.round(b.ancho)} m · Largo ${Math.round(b.largo)} m`,
      b.centro.x,
      y,
      b.color,
      pxPorMetro,
      giroTexto,
      factor,
    );
  }
  c.lineas.forEach((l, i) => {
    // En la banda, una arriba y otra abajo si hay dos equipos.
    const y = i % 2 === 0 ? 2.5 * factor : campo.ancho - 2.5 * factor;
    etiqueta(ctx, "Último defensor", l.x, y, l.color, pxPorMetro, giroTexto, factor);
  });
}
