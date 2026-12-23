"use client";

import { useEffect, useState } from "react";
import { estadoDeSincronizacion, type EstadoSincronizacion } from "@/core/sincronizar/estado";
import { cargarEstadoSinc, sincronizarAhora, useSinc } from "@/sincronizar/estado";
import { haceCuanto } from "../fechas";

const IconoNube = () => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M7 18a4.5 4.5 0 1 1 .9-8.9A6 6 0 0 1 19 11a3.5 3.5 0 0 1-1 7H7Z" />
    <path d="M12 15V11m0 0-2 2m2-2 2 2" />
  </svg>
);

const COLOR = {
  "sin-cuenta": "bg-white/40",
  pendiente: "bg-amber-300",
  "al-dia": "bg-emerald-400",
} as const;

function textos(e: EstadoSincronizacion) {
  switch (e.tipo) {
    case "sin-cuenta":
      return {
        titulo: "Sin cuenta de Google",
        corto: "Sin cuenta",
        detalle: "Lo guardado solo está en este dispositivo.",
        boton: "Conectar con Google",
      };
    case "pendiente":
      return {
        titulo: "Cambios sin subir",
        corto: "Sin subir",
        detalle: e.ultima
          ? `Última sincronización: ${haceCuanto(e.ultima)}.`
          : "Aún no has sincronizado.",
        boton: "Sincronizar",
      };
    case "al-dia":
      return {
        titulo: "Todo subido",
        corto: "Subido",
        detalle: `Última sincronización: ${haceCuanto(e.ultima)}.`,
        boton: "Sincronizar",
      };
  }
}

/** El estado de la sincronización y el botón para sincronizar, en cualquier sección. */
export function EstadoSinc({ forma }: { forma: "menu" | "barra" | "editor" }) {
  const { cargado, conectado, ultima, ultimoCambio, ocupado, mensaje, error } = useSinc();
  const [, setReloj] = useState(0);
  useEffect(() => {
    void cargarEstadoSinc();
    // Para que «hace X min» se vaya actualizando.
    const id = setInterval(() => setReloj((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);
  if (!cargado) return null;
  const estado = estadoDeSincronizacion({
    conectado,
    ultima: ultima?.t ?? null,
    ultimoCambio,
  });
  const t = textos(estado);
  const sincronizar = () => void sincronizarAhora();

  if (forma === "barra") {
    return (
      <button
        type="button"
        onClick={sincronizar}
        disabled={ocupado}
        aria-label={`${t.titulo}. ${t.boton}`}
        title={`${t.titulo}. ${t.detalle}`}
        data-testid="estado-sinc-barra"
        className="ml-auto flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-semibold text-white/85 hover:bg-white/10 disabled:opacity-60"
      >
        <span className={`h-2 w-2 rounded-full ${COLOR[estado.tipo]}`} aria-hidden="true" />
        {ocupado ? "Sincronizando…" : t.corto}
        <IconoNube />
      </button>
    );
  }

  return (
    <div
      className={`flex flex-col gap-1.5 ${forma === "menu" ? "rounded-xl bg-white/5 p-2.5 ring-1 ring-white/8" : "px-3 pt-1 pb-1"}`}
      data-testid={forma === "menu" ? "estado-sinc" : "estado-sinc-editor"}
    >
      <p className="flex items-center gap-2 text-[13px] font-semibold text-white/90">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${COLOR[estado.tipo]}`}
          aria-hidden="true"
        />
        {t.titulo}
      </p>
      <p className="text-[12px] leading-snug text-white/55">
        {ocupado ? (mensaje ?? "Sincronizando…") : t.detalle}
      </p>
      {error && !ocupado && <p className="text-[12px] leading-snug text-red-300">{error}</p>}
      <button
        type="button"
        role={forma === "editor" ? "menuitem" : undefined}
        onClick={sincronizar}
        disabled={ocupado}
        className="flex min-h-10 items-center justify-center gap-2 rounded-lg bg-white/10 px-3 text-[13px] font-semibold text-white hover:bg-white/15 disabled:opacity-60"
      >
        <IconoNube />
        {ocupado ? "Sincronizando…" : t.boton}
      </button>
    </div>
  );
}
