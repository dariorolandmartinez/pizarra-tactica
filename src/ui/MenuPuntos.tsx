"use client";

import { useState } from "react";
import { IconoMas } from "./iconos";

export interface OpcionMenu {
  texto: string;
  alPulsar: () => void;
  peligro?: boolean;
}

/** Botón de tres puntos que abre un menú pequeño (Renombrar, Borrar…). */
export function MenuPuntos({ etiqueta, opciones }: { etiqueta: string; opciones: OpcionMenu[] }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="relative">
      <button
        type="button"
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
        className="grid h-10 w-10 place-items-center rounded-xl hover:bg-white/10 active:bg-white/20"
      >
        <IconoMas />
      </button>
      {abierto && (
        <>
          <div className="fixed inset-0 z-30" onPointerDown={() => setAbierto(false)} />
          <div
            role="menu"
            className="absolute right-0 bottom-11 z-40 flex w-44 flex-col gap-1 rounded-2xl bg-slate-900 p-2 shadow-2xl ring-1 ring-white/10"
          >
            {opciones.map((o) => (
              <button
                key={o.texto}
                role="menuitem"
                type="button"
                onClick={() => {
                  setAbierto(false);
                  o.alPulsar();
                }}
                className={`min-h-11 rounded-xl px-3 text-left text-[15px] hover:bg-white/10 ${
                  o.peligro ? "text-red-200" : ""
                }`}
              >
                {o.texto}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
