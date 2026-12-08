"use client";

import { useEffect, type ReactNode } from "react";

/** Ventana modal táctil: se cierra con Esc o tocando fuera. */
export function Modal({
  titulo,
  children,
  alCerrar,
}: {
  titulo: string;
  children: ReactNode;
  alCerrar: () => void;
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        alCerrar();
      }
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [alCerrar]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      <div className="flex max-h-[92dvh] w-[min(520px,100%)] touch-pan-y flex-col gap-4 overflow-y-auto overscroll-contain rounded-3xl bg-slate-900 p-5 text-white shadow-2xl ring-1 ring-white/10">
        <h2 className="text-lg font-semibold">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}
