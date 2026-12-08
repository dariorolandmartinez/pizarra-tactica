"use client";

import dynamic from "next/dynamic";

// Konva, IndexedDB y el resto solo existen en el navegador: nada de prerender en servidor.
const EditorApp = dynamic(() => import("./EditorApp"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 grid place-items-center bg-[#1f6b2c] text-lg text-white/80">
      Cargando pizarra…
    </div>
  ),
});

export function CargadorEditor() {
  return <EditorApp />;
}
