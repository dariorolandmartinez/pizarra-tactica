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

/**
 * Etiqueta en una «pastilla» oscura, siempre derecha en pantalla. `donde` recibe lo que mide la
 * pastilla en metros (ancho y alto en pantalla) y devuelve su centro, para poder dejarla dentro
 * del campo.
 */
function etiqueta(
  ctx: Ctx2D,
  texto: string,
  donde: (anchoM: number, altoM: number) => { x: number; y: number },
  color: string,
  pxPorMetro: number,
  giro: number,
  factor: number,
): void {
  const tam = Math.max(11, 1.4 * factor * pxPorMetro);
  ctx.save();
  ctx.font = `700 ${tam.toFixed(1)}px ${FUENTE}`;
  const w = ctx.measureText(texto).width + tam * 0.9;
  const h = tam * 1.6;
  const { x, y } = donde(w / pxPorMetro, h / pxPorMetro);
  ctx.translate(x, y);
  ctx.rotate((giro * Math.PI) / 180);
  ctx.scale(1 / pxPorMetro, 1 / pxPorMetro);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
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

const entre = (v: number, min: number, max: number) =>
  min > max ? (min + max) / 2 : Math.min(max, Math.max(min, v));

/** De varios sitios posibles, el que deja más lejos a los jugadores (el primero si empatan). */
function mejorSitio(
  candidatos: readonly { x: number; y: number }[],
  puntos: readonly { x: number; y: number }[],
): { x: number; y: number } {
  let mejor = candidatos[0]!;
  let distancia = -1;
  for (const c of candidatos) {
    const d = Math.min(Infinity, ...puntos.map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
    if (d > distancia + 0.5) {
      mejor = c;
      distancia = d;
    }
  }
  return mejor;
}

/**
 * Medidas del bloque y «Último defensor» (encima de los jugadores para que se lean). Con el campo
 * en horizontal la pantalla «abajo» es +y; en vertical (girado −90°) es −x.
 */
export function pintarEtiquetasCapas(
  ctx: Ctx2D,
  c: CapasCalculadas,
  pxPorMetro: number,
  giroTexto: number,
  campo: { largo: number; ancho: number },
  factor: number,
): void {
  const vertical = Math.abs(giroTexto) % 180 !== 0;
  const hueco = 1.2 * factor;
  for (const b of c.bloques) {
    const xs = b.contorno.map((p) => p.x);
    const ys = b.contorno.map((p) => p.y);
    etiqueta(
      ctx,
      `Ancho ${Math.round(b.ancho)} m · Largo ${Math.round(b.largo)} m`,
      (w, h) => {
        // Debajo del bloque en pantalla (o encima), centrada, dentro del campo y sin tapar.
        if (!vertical) {
          const x = entre(b.centro.x, w / 2, campo.largo - w / 2);
          const sitios = [Math.max(...ys) + hueco + h / 2, Math.min(...ys) - hueco - h / 2]
            .filter((y) => y - h / 2 > 0 && y + h / 2 < campo.ancho)
            .map((y) => ({ x, y }));
          return sitios.length ? mejorSitio(sitios, c.puntos) : b.centro;
        }
        const y = entre(b.centro.y, w / 2, campo.ancho - w / 2);
        const sitios = [Math.min(...xs) - hueco - h / 2, Math.max(...xs) + hueco + h / 2]
          .filter((x) => x - h / 2 > 0 && x + h / 2 < campo.largo)
          .map((x) => ({ x, y }));
        return sitios.length ? mejorSitio(sitios, c.puntos) : b.centro;
      },
      b.color,
      pxPorMetro,
      giroTexto,
      factor,
    );
  }
  c.lineas.forEach((l, i) => {
    // Junto a la banda (una a cada lado si hay dos equipos), sin salirse del campo.
    etiqueta(
      ctx,
      "Último defensor",
      (w, h) => {
        const medio = (vertical ? w : h) / 2 + 0.6 * factor;
        const lados = [
          { x: l.x, y: medio },
          { x: l.x, y: campo.ancho - medio },
        ];
        return mejorSitio(i % 2 === 0 ? lados : lados.reverse(), c.puntos);
      },
      l.color,
      pxPorMetro,
      giroTexto,
      factor,
    );
  });
}
