"use client";

import { presetPorId } from "@/core/model/elementos";
import { usePizarra } from "@/store/pizarra";
import { IconoCheck } from "../iconos";

const FLECHAS = {
  pase: "un pase",
  desmarque: "un desmarque",
  conduccion: "una conducción",
  linea: "una línea",
  lineaDiscontinua: "una línea discontinua",
} as const;

/** Indica qué hace la herramienta activa y cómo volver a «Mover». */
export function Pista() {
  const herramienta = usePizarra((s) => s.herramienta);
  const fijar = usePizarra((s) => s.fijarHerramienta);
  if (herramienta.tipo === "mover") return null;
  const texto =
    herramienta.tipo === "colocar"
      ? `Toca el campo para añadir: ${presetPorId(herramienta.presetId)?.etiqueta ?? ""}`
      : herramienta.tipo === "flecha"
        ? `Arrastra sobre el campo para dibujar ${FLECHAS[herramienta.flecha]}`
        : herramienta.tipo === "zona"
          ? `Arrastra para marcar un ${herramienta.forma === "rect" ? "rectángulo" : "círculo"} (o toca para uno estándar)`
          : herramienta.tipo === "lapiz"
            ? "Dibuja con el dedo o el ratón"
            : "Toca el campo donde quieras el texto";
  return (
    <div
      role="status"
      data-testid="pista"
      className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-slate-950/88 py-1 pr-1 pl-4 text-[14px] text-white shadow-xl ring-1 ring-white/10 backdrop-blur"
    >
      <span className="min-w-0 truncate">{texto}</span>
      <button
        type="button"
        onClick={() => fijar({ tipo: "mover" })}
        className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full bg-amber-400 px-3 text-[14px] font-semibold text-slate-950 active:bg-amber-300"
      >
        <IconoCheck />
        Listo
      </button>
    </div>
  );
}
