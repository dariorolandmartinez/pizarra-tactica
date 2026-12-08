"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { CAMPOS } from "@/core/model/pizarra";
import { usePizarra } from "@/store/pizarra";
import {
  IconoCampo,
  IconoCentrar,
  IconoDeshacer,
  IconoImagen,
  IconoMas,
  IconoRehacer,
} from "../iconos";

function BotonIcono({
  etiqueta,
  children,
  onClick,
  desactivado = false,
  conTexto,
}: {
  etiqueta: string;
  children: ReactNode;
  onClick: () => void;
  desactivado?: boolean;
  conTexto?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactivado}
      aria-label={etiqueta}
      title={etiqueta}
      className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-white/10 active:bg-white/20 disabled:opacity-35"
    >
      {children}
      {conTexto && <span className="hidden md:inline">{conTexto}</span>}
    </button>
  );
}

const TEXTO_GUARDADO = {
  "sin-cambios": "",
  pendiente: "Guardando…",
  guardado: "Guardado",
  error: "No se pudo guardar",
} as const;

export function BarraSuperior({
  alAbrirCampo,
  alExportarImagen,
  alVaciar,
}: {
  alAbrirCampo: () => void;
  alExportarImagen: () => void;
  alVaciar: () => void;
}) {
  const doc = usePizarra((s) => s.doc);
  const hayPasado = usePizarra((s) => s.pasado.length > 0);
  const hayFuturo = usePizarra((s) => s.futuro.length > 0);
  const guardado = usePizarra((s) => s.guardado);
  const zoom = usePizarra((s) => s.zoom);
  const { deshacer, rehacer, fijarZoom } = usePizarra.getState();
  const [menu, setMenu] = useState(false);

  const campo =
    doc.campo.tipo === "libre"
      ? `${doc.campo.largo} × ${doc.campo.ancho} m`
      : CAMPOS[doc.campo.tipo].nombre;
  const vista = doc.vista === "medio" ? "Medio campo" : "Completo";

  return (
    <header className="pointer-events-auto relative flex items-center gap-1 rounded-2xl bg-slate-950/88 p-1 shadow-xl ring-1 ring-white/10 backdrop-blur">
      <BotonIcono etiqueta="Menú" onClick={() => setMenu((v) => !v)}>
        <IconoMas />
      </BotonIcono>

      <button
        type="button"
        onClick={alAbrirCampo}
        data-testid="boton-campo"
        className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-2 text-white transition-colors hover:bg-white/10 active:bg-white/20 sm:flex-none sm:px-3"
      >
        <IconoCampo />
        <span className="min-w-0 truncate text-[14px] font-semibold">
          {campo}
          <span className="font-normal text-white/60"> · {vista}</span>
        </span>
      </button>

      <span
        className={`hidden text-[12px] lg:inline ${guardado === "error" ? "text-red-300" : "text-white/50"}`}
        role="status"
      >
        {TEXTO_GUARDADO[guardado]}
      </span>

      <div className="ml-auto flex items-center gap-0.5">
        {zoom.escala > 1 && (
          <BotonIcono
            etiqueta="Ver todo el campo"
            onClick={() => fijarZoom({ escala: 1, x: 0, y: 0 })}
          >
            <IconoCentrar />
          </BotonIcono>
        )}
        <BotonIcono etiqueta="Deshacer" onClick={deshacer} desactivado={!hayPasado}>
          <IconoDeshacer />
        </BotonIcono>
        <BotonIcono etiqueta="Rehacer" onClick={rehacer} desactivado={!hayFuturo}>
          <IconoRehacer />
        </BotonIcono>
        <BotonIcono etiqueta="Guardar imagen" onClick={alExportarImagen} conTexto="Imagen">
          <IconoImagen />
        </BotonIcono>
      </div>

      {menu && (
        <>
          <div className="fixed inset-0 z-40" onPointerDown={() => setMenu(false)} />
          <div
            role="menu"
            className="absolute top-full left-0 z-50 mt-2 flex w-64 flex-col gap-1 rounded-2xl bg-slate-900 p-2 text-white shadow-2xl ring-1 ring-white/10"
          >
            <button
              role="menuitem"
              type="button"
              className="min-h-11 rounded-xl px-3 text-left text-[15px] hover:bg-white/10 active:bg-white/20"
              onClick={() => {
                setMenu(false);
                alAbrirCampo();
              }}
            >
              Cambiar campo…
            </button>
            <button
              role="menuitem"
              type="button"
              className="min-h-11 rounded-xl px-3 text-left text-[15px] text-red-200 hover:bg-white/10 active:bg-white/20"
              onClick={() => {
                setMenu(false);
                alVaciar();
              }}
            >
              Vaciar pizarra
            </button>
            <Link
              role="menuitem"
              href="/prototipo/"
              className="flex min-h-11 items-center rounded-xl px-3 text-[15px] text-white/80 hover:bg-white/10 active:bg-white/20"
            >
              Prueba técnica de vídeo (Fase 0)
            </Link>
            <p className="px-3 pt-1 pb-1 text-[12px] text-white/50">
              {guardado === "error"
                ? "No se ha podido guardar en este dispositivo."
                : "Se guarda sola en este dispositivo."}
            </p>
          </div>
        </>
      )}
    </header>
  );
}
