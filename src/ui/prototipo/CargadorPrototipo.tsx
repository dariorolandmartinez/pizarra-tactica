"use client";

import dynamic from "next/dynamic";

// Konva y WebCodecs solo existen en el navegador: nada de prerender en servidor.
const PrototipoApp = dynamic(() => import("./PrototipoApp"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 grid place-items-center bg-[#1f6b2c] text-lg text-white/80">
      Cargando pizarra…
    </div>
  ),
});

export function CargadorPrototipo() {
  return <PrototipoApp />;
}
