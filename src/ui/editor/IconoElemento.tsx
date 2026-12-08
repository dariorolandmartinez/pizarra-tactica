"use client";

import { useEffect, useRef } from "react";
import type { FormaZona, TipoFlecha, TipoElemento } from "@/core/model/pizarra";
import {
  cajaElemento,
  pintarDibujo,
  pintarElemento,
  pintarFlecha,
  pintarZona,
} from "@/render/pintoresPizarra";

type Pintor = (ctx: CanvasRenderingContext2D, tam: number) => void;

function Lienzo({ pintar, tam }: { pintar: Pintor; tam: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = Math.round(tam * dpr);
    c.height = Math.round(tam * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, tam, tam);
    pintar(ctx, tam);
  }, [pintar, tam]);
  return <canvas ref={ref} style={{ width: tam, height: tam }} aria-hidden />;
}

/** Miniatura de un elemento dibujada con el mismo pintor que el campo. */
export function IconoElemento({
  tipo,
  color,
  dorsal,
  tam = 34,
}: {
  tipo: TipoElemento;
  color: string;
  dorsal?: string;
  tam?: number;
}) {
  const pintar: Pintor = (ctx, t) => {
    const el = { id: "", tipo, x: 0, y: 0, rotacion: 0, escala: 1, color, dorsal };
    const caja = cajaElemento(el, 1);
    const s = (t * 0.82) / Math.max(caja.ancho, caja.alto);
    ctx.translate(t / 2, t / 2);
    ctx.scale(s, s);
    pintarElemento(ctx, el, 1, s);
  };
  return <Lienzo pintar={pintar} tam={tam} />;
}

/** Miniatura de un tipo de flecha. */
export function IconoFlecha({
  tipo,
  color,
  tam = 34,
}: {
  tipo: TipoFlecha;
  color: string;
  tam?: number;
}) {
  const pintar: Pintor = (ctx, t) => {
    ctx.fillStyle = "#2e8b3a";
    ctx.beginPath();
    ctx.roundRect(0, 0, t, t, 6);
    ctx.fill();
    const s = t / 12;
    ctx.scale(s, s);
    pintarFlecha(
      ctx,
      { tipo, color, desde: { x: 1.8, y: 9.8 }, hasta: { x: 10.3, y: 2.3 } },
      // Más grueso que en el campo para que en el icono se vea bien la punta.
      0.95,
      s,
    );
  };
  return <Lienzo pintar={pintar} tam={tam} />;
}

function fondoCesped(ctx: CanvasRenderingContext2D, t: number) {
  ctx.fillStyle = "#2e8b3a";
  ctx.beginPath();
  ctx.roundRect(0, 0, t, t, 6);
  ctx.fill();
}

/** Miniatura de una zona (rectángulo o círculo) discontinua con relleno. */
export function IconoZona({ forma, tam = 34 }: { forma: FormaZona; tam?: number }) {
  const pintar: Pintor = (ctx, t) => {
    fondoCesped(ctx, t);
    const s = t / 12;
    ctx.translate(t / 2, t / 2);
    ctx.scale(s, s);
    pintarZona(
      ctx,
      {
        forma,
        ancho: forma === "rect" ? 8.6 : 8,
        alto: forma === "rect" ? 6.4 : 8,
        color: "#ffffff",
        discontinua: true,
        relleno: true,
      },
      0.55,
      s,
    );
  };
  return <Lienzo pintar={pintar} tam={tam} />;
}

/** Miniatura del lápiz: un garabato. */
export function IconoTrazoLibre({ tam = 34 }: { tam?: number }) {
  const pintar: Pintor = (ctx, t) => {
    fondoCesped(ctx, t);
    const s = t / 12;
    ctx.scale(s, s);
    const puntos = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 23) * Math.PI * 2.4;
      return { x: 2 + (i / 23) * 8, y: 6 + Math.sin(a) * 2.6 };
    });
    pintarDibujo(ctx, { puntos, color: "#ffffff", grosor: 1 }, 1.4, s);
  };
  return <Lienzo pintar={pintar} tam={tam} />;
}
