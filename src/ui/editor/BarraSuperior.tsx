"use client";

import { useState, type ReactNode } from "react";
import { TIPOS_EJERCICIO, nombreCampo } from "@/core/model/pizarra";
import { usePizarra } from "@/store/pizarra";
import { SelectorMedia } from "../analisis/SelectorMedia";
import { EstadoSinc } from "../sinc/EstadoSinc";
import {
  IconoCampo,
  IconoExportar,
  IconoMedia,
  IconoCentrar,
  IconoDeshacer,
  IconoImagen,
  IconoMas,
  IconoPresentar,
  IconoRehacer,
  IconoVideo,
  IconoVolver,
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
      className="inline-flex h-11 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2 text-[14px] font-semibold text-white transition-colors hover:bg-white/10 active:bg-white/20 disabled:opacity-35 sm:min-w-11 sm:px-2.5"
    >
      {children}
      {conTexto && <span className="hidden lg:inline">{conTexto}</span>}
    </button>
  );
}

const TEXTO_GUARDADO = {
  "sin-cambios": "",
  pendiente: "Guardando…",
  guardado: "Guardado",
  error: "No se pudo guardar",
} as const;

function ElementoMenu({
  children,
  onClick,
  peligro = false,
}: {
  children: ReactNode;
  onClick: () => void;
  peligro?: boolean;
}) {
  return (
    <button
      role="menuitem"
      type="button"
      className={`min-h-11 rounded-xl px-3 text-left text-[15px] hover:bg-white/10 active:bg-white/20 ${
        peligro ? "text-red-200" : "text-white"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function BarraSuperior({
  alVolver,
  alAbrirFicha,
  alAbrirCampo,
  alExportarImagen,
  alExportarVideo,
  alVaciar,
  alGuardarPlantilla,
  alAnadirSistema,
  alExportarArchivo,
  alPresentar,
}: {
  alVolver: () => void;
  alAbrirFicha: () => void;
  alAbrirCampo: () => void;
  alExportarImagen: () => void;
  alExportarVideo: () => void;
  alVaciar: () => void;
  alGuardarPlantilla: () => void;
  alAnadirSistema: () => void;
  alExportarArchivo: () => void;
  alPresentar: () => void;
}) {
  const doc = usePizarra((s) => s.doc);
  const hayPasado = usePizarra((s) => s.pasado.length > 0);
  const hayFuturo = usePizarra((s) => s.futuro.length > 0);
  const guardado = usePizarra((s) => s.guardado);
  const zoom = usePizarra((s) => s.zoom);
  const reproduciendo = usePizarra((s) => s.reproduciendo);
  const { deshacer, rehacer, fijarZoom } = usePizarra.getState();
  const [menu, setMenu] = useState(false);
  const [exportar, setExportar] = useState(false);
  const cerrarExportarY = (f: () => void) => () => {
    setExportar(false);
    f();
  };

  const campo = nombreCampo(doc.campo);
  const vista = doc.vista === "medio" ? "Medio campo" : "Completo";
  const cerrarY = (f: () => void) => () => {
    setMenu(false);
    f();
  };

  return (
    <header className="pointer-events-auto relative flex items-center gap-0.5 rounded-2xl bg-slate-950/88 p-1 shadow-xl ring-1 ring-white/10 backdrop-blur">
      <BotonIcono etiqueta="Mis ejercicios" onClick={alVolver}>
        <IconoVolver />
      </BotonIcono>

      <button
        type="button"
        onClick={alAbrirFicha}
        data-testid="boton-ficha"
        className="flex h-11 min-w-0 flex-1 flex-col items-start justify-center rounded-xl px-2 text-left transition-colors hover:bg-white/10 active:bg-white/20 sm:flex-none sm:px-3"
      >
        <span className="w-full truncate text-[15px] leading-tight font-semibold text-white">
          {doc.nombre}
        </span>
        <span className="w-full truncate text-[11px] leading-tight text-white/55">
          {TIPOS_EJERCICIO[doc.tipo].nombre}
          {guardado !== "sin-cambios" && ` · ${TEXTO_GUARDADO[guardado]}`}
        </span>
      </button>

      <button
        type="button"
        onClick={alAbrirCampo}
        data-testid="boton-campo"
        className="hidden h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-white transition-colors hover:bg-white/10 active:bg-white/20 md:flex"
      >
        <IconoCampo />
        <span className="text-[14px] font-semibold">
          {campo}
          <span className="font-normal text-white/60"> · {vista}</span>
        </span>
      </button>

      <div className="ml-auto flex items-center gap-0.5">
        {zoom.escala > 1 && (
          <BotonIcono
            etiqueta="Ver todo el campo"
            onClick={() => fijarZoom({ escala: 1, x: 0, y: 0 })}
          >
            <IconoCentrar />
          </BotonIcono>
        )}
        <BotonIcono
          etiqueta="Deshacer"
          onClick={deshacer}
          desactivado={!hayPasado || reproduciendo}
        >
          <IconoDeshacer />
        </BotonIcono>
        <BotonIcono etiqueta="Rehacer" onClick={rehacer} desactivado={!hayFuturo || reproduciendo}>
          <IconoRehacer />
        </BotonIcono>
        <SelectorMedia>
          {(abrir) => (
            <BotonIcono etiqueta="Abrir vídeo o imagen para explicar" onClick={abrir}>
              <IconoMedia />
            </BotonIcono>
          )}
        </SelectorMedia>
        <span className="hidden sm:flex">
          <BotonIcono etiqueta="Presentar" onClick={alPresentar} conTexto="Presentar">
            <IconoPresentar />
          </BotonIcono>
        </span>
        <span className="hidden items-center gap-0.5 sm:flex">
          <BotonIcono etiqueta="Guardar imagen" onClick={alExportarImagen} conTexto="Imagen">
            <IconoImagen />
          </BotonIcono>
          <BotonIcono etiqueta="Exportar vídeo" onClick={alExportarVideo} conTexto="Vídeo">
            <IconoVideo />
          </BotonIcono>
        </span>
        <span className="relative sm:hidden">
          <BotonIcono etiqueta="Exportar" onClick={() => setExportar((v) => !v)}>
            <IconoExportar />
          </BotonIcono>
          {exportar && (
            <>
              <div className="fixed inset-0 z-40" onPointerDown={() => setExportar(false)} />
              <div
                role="menu"
                className="absolute top-full right-0 z-50 mt-2 flex w-56 flex-col gap-1 rounded-2xl bg-slate-900 p-2 text-white shadow-2xl ring-1 ring-white/10"
              >
                <ElementoMenu onClick={cerrarExportarY(alExportarImagen)}>
                  Guardar imagen
                </ElementoMenu>
                <ElementoMenu onClick={cerrarExportarY(alExportarVideo)}>
                  Exportar vídeo
                </ElementoMenu>
              </div>
            </>
          )}
        </span>
        <BotonIcono etiqueta="Menú" onClick={() => setMenu((v) => !v)}>
          <IconoMas />
        </BotonIcono>
      </div>

      {menu && (
        <>
          <div className="fixed inset-0 z-40" onPointerDown={() => setMenu(false)} />
          <div
            role="menu"
            className="absolute top-full right-0 z-50 mt-2 flex w-64 flex-col gap-1 rounded-2xl bg-slate-900 p-2 text-white shadow-2xl ring-1 ring-white/10"
          >
            <ElementoMenu onClick={cerrarY(alPresentar)}>
              Presentar (pantalla completa)
            </ElementoMenu>
            <ElementoMenu onClick={cerrarY(alAbrirFicha)}>Nombre y descripción…</ElementoMenu>
            <ElementoMenu onClick={cerrarY(alAbrirCampo)}>
              Campo: {campo} · {vista}…
            </ElementoMenu>
            <ElementoMenu onClick={cerrarY(alAnadirSistema)}>Añadir un sistema…</ElementoMenu>
            <ElementoMenu onClick={cerrarY(alGuardarPlantilla)}>
              Guardar como plantilla…
            </ElementoMenu>
            <ElementoMenu onClick={cerrarY(alExportarArchivo)}>
              Exportar a archivo (para otro entrenador)
            </ElementoMenu>
            <ElementoMenu onClick={cerrarY(alVaciar)} peligro>
              Vaciar pizarra
            </ElementoMenu>
            <ElementoMenu onClick={cerrarY(alVolver)}>Volver a mis ejercicios</ElementoMenu>
            <p className="px-3 pt-1 pb-1 text-[12px] text-white/50">
              {guardado === "error"
                ? "No se ha podido guardar en este dispositivo."
                : "Se guarda en este dispositivo."}
            </p>
            <div className="border-t border-white/10 pt-1">
              <EstadoSinc forma="editor" />
            </div>
          </div>
        </>
      )}
    </header>
  );
}
