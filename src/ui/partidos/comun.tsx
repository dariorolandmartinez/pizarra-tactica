"use client";

import type { ReactNode } from "react";
import { PALETA, tonoVisible } from "@/core/model/elementos";

/** Piezas pequeñas compartidas por las pantallas de partidos. */

export function Pestana({
  activa,
  children,
  onClick,
}: {
  activa: boolean;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={activa}
      onClick={onClick}
      className={`min-h-10 rounded-xl px-3 text-[14px] font-semibold whitespace-nowrap transition-colors ${
        activa ? "bg-amber-400 text-white" : "text-white/80 hover:bg-white/10"
      }`}
    >
      {children}
    </button>
  );
}

export function Segmentos<T extends string | number>({
  valor,
  opciones,
  alCambiar,
  etiqueta,
}: {
  valor: T;
  opciones: readonly { valor: T; texto: string }[];
  alCambiar: (v: T) => void;
  etiqueta: string;
}) {
  return (
    <div role="group" aria-label={etiqueta} className="flex gap-1 rounded-2xl bg-white/6 p-1">
      {opciones.map((o) => (
        <button
          key={String(o.valor)}
          type="button"
          aria-pressed={valor === o.valor}
          onClick={() => alCambiar(o.valor)}
          className={`min-h-10 flex-1 rounded-xl px-3 text-[14px] font-semibold whitespace-nowrap ${
            valor === o.valor ? "bg-white/20 text-white" : "text-white/70 hover:bg-white/10"
          }`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

export function SelectorColor({
  valor,
  alCambiar,
  etiqueta,
}: {
  valor: string;
  alCambiar: (c: string) => void;
  etiqueta: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={etiqueta}>
      {PALETA.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Color ${c}`}
          aria-pressed={valor === c}
          onClick={() => alCambiar(c)}
          className={`h-8 w-8 rounded-full ${valor === c ? "ring-4 ring-amber-400" : "ring-1 ring-white/30"}`}
          style={{ background: tonoVisible(c) }}
        />
      ))}
    </div>
  );
}

export function Campo({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
      {etiqueta}
      {children}
    </label>
  );
}

export const claseEntrada =
  "min-h-11 rounded-xl bg-white/10 px-3 text-[16px] text-white placeholder:text-white/35 focus:outline-2 focus:outline-amber-400";

export function fechaCorta(ms: number): string {
  return new Date(ms).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** «2026-12-09» para un <input type="date"> y vuelta. */
export function aFechaInput(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function deFechaInput(v: string): number {
  const [y, m, d] = v.split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d, 12).getTime() : Date.now();
}
