"use client";

import dynamic from "next/dynamic";

// Konva, IndexedDB y el resto solo existen en el navegador: nada de prerender en servidor.
const App = dynamic(() => import("./App"), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 grid place-items-center bg-[#0f2a17] text-lg text-white/80">
      Cargando…
    </div>
  ),
});

export function CargadorApp() {
  return <App />;
}
