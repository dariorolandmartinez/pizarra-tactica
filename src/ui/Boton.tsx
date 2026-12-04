import type { ButtonHTMLAttributes } from "react";

type Variante = "normal" | "principal" | "fantasma";

const ESTILOS: Record<Variante, string> = {
  normal: "bg-white/12 text-white active:bg-white/25 hover:bg-white/18",
  principal: "bg-amber-400 text-slate-950 active:bg-amber-300 hover:bg-amber-300",
  fantasma: "bg-transparent text-white/85 active:bg-white/15 hover:bg-white/10",
};

/** Botón táctil: objetivo mínimo de 44 px de alto. */
export function Boton({
  variante = "normal",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-3.5 text-[15px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 disabled:pointer-events-none disabled:opacity-40 ${ESTILOS[variante]} ${className}`}
      {...props}
    />
  );
}
