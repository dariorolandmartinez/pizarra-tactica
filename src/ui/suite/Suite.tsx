"use client";

import { useEffect, useState, type ReactNode } from "react";
import { IconoCerrar, IconoMenu } from "../iconos";
import { hashDe, type Ruta } from "../rutas";
import { EstadoSinc } from "../sinc/EstadoSinc";
import { MODULOS, moduloDeRuta, type Modulo } from "./modulos";

function Enlace({
  modulo,
  activo,
  alElegir,
}: {
  modulo: Modulo;
  activo: boolean;
  alElegir: () => void;
}) {
  const Icono = modulo.icono;
  return (
    <a
      href={hashDe(modulo.ruta)}
      onClick={alElegir}
      aria-current={activo ? "page" : undefined}
      className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition-colors ${
        activo ? "bg-amber-400 text-white" : "text-white/85 hover:bg-white/10 active:bg-white/15"
      }`}
    >
      <Icono />
      <span className="min-w-0 flex-1 py-2 leading-snug">{modulo.nombre}</span>
      {modulo.grupo === "futuro" && (
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            activo ? "bg-slate-950/15" : "bg-white/10 text-white/60"
          }`}
        >
          Pronto
        </span>
      )}
    </a>
  );
}

function MenuLateral({ activo, alElegir }: { activo: Modulo; alElegir: () => void }) {
  const principales = MODULOS.filter((m) => m.grupo === "principal");
  const futuros = MODULOS.filter((m) => m.grupo === "futuro");
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto overscroll-contain p-3">
      <div className="px-2 pt-1">
        <p className="text-[19px] leading-tight font-bold tracking-tight">Suite táctica</p>
        <p className="text-[12px] text-white/50">Fútbol 7 · Fútbol 11</p>
      </div>
      <nav aria-label="Menú principal" className="flex flex-col gap-1">
        {principales.map((m) => (
          <Enlace key={m.id} modulo={m} activo={m.id === activo.id} alElegir={alElegir} />
        ))}
        {futuros.length > 0 && (
          <>
            <p className="px-3 pt-4 pb-1 text-[12px] font-semibold tracking-wide text-white/45 uppercase">
              Más adelante
            </p>
            {futuros.map((m) => (
              <Enlace key={m.id} modulo={m} activo={m.id === activo.id} alElegir={alElegir} />
            ))}
          </>
        )}
      </nav>
      {/* Justo debajo de las secciones (no al fondo): en el móvil la barra del navegador lo tapaba. */}
      <nav aria-label="Ajustes" className="flex flex-col gap-1 border-t border-white/8 pt-3">
        {MODULOS.filter((m) => m.grupo === "sistema").map((m) => (
          <Enlace key={m.id} modulo={m} activo={m.id === activo.id} alElegir={alElegir} />
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-2">
        <EstadoSinc forma="menu" />
        <p className="px-2 text-[12px] text-white/40">Se guarda en este dispositivo.</p>
      </div>
    </div>
  );
}

/**
 * Estructura de la suite: menú lateral fijo en tablet apaisada y ordenador; en el móvil, una
 * barra arriba con el botón de menú que abre el mismo menú por encima.
 */
export function Suite({ ruta, children }: { ruta: Ruta; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  const activo = moduloDeRuta(ruta);

  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [abierto]);

  return (
    <div
      className="fixed inset-0 flex bg-fondo text-white select-none"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
      data-testid="suite"
    >
      <aside className="hidden w-56 shrink-0 border-r border-white/10 bg-slate-950/60 md:block">
        <MenuLateral activo={activo} alElegir={() => {}} />
      </aside>

      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-1 border-b border-white/10 px-2 md:hidden">
          <button
            type="button"
            aria-label="Abrir menú"
            onClick={() => setAbierto(true)}
            className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white/10 active:bg-white/20"
          >
            <IconoMenu />
          </button>
          <span className="min-w-0 truncate text-[16px] font-semibold">{activo.nombre}</span>
          <EstadoSinc forma="barra" />
        </div>
        <main className="relative min-h-0 flex-1">{children}</main>
      </div>

      {abierto && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menú"
        >
          <div className="relative h-full w-[min(260px,80vw)] bg-slate-950 shadow-2xl ring-1 ring-white/10">
            <button
              type="button"
              aria-label="Cerrar menú"
              onClick={() => setAbierto(false)}
              className="absolute top-3 right-3 grid h-11 w-11 place-items-center rounded-xl hover:bg-white/10"
            >
              <IconoCerrar />
            </button>
            <MenuLateral activo={activo} alElegir={() => setAbierto(false)} />
          </div>
          <div className="flex-1 bg-black/55" onPointerDown={() => setAbierto(false)} />
        </div>
      )}
    </div>
  );
}
