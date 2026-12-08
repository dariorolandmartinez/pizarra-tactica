"use client";

import { useState } from "react";
import { SelectorMedia } from "../analisis/SelectorMedia";
import { Boton } from "../Boton";
import { IconoCheck, IconoMedia } from "../iconos";
import type { Modulo } from "./modulos";

/** Página de una sección en preparación: qué tendrá y, si ya hay algo, acceso directo. */
export function PaginaModulo({ modulo }: { modulo: Modulo }) {
  const [error, setError] = useState<string | null>(null);
  const Icono = modulo.icono;
  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid={`modulo-${modulo.id}`}
    >
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-4 py-6 sm:px-6">
        <header className="flex items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10">
            <Icono />
          </span>
          <div className="min-w-0">
            <h1 className="text-[26px] leading-tight font-bold tracking-tight">{modulo.nombre}</h1>
            <p className="mt-1 text-[15px] text-white/70">{modulo.descripcion}</p>
          </div>
        </header>

        <p className="w-fit rounded-full bg-amber-400/15 px-3 py-1 text-[13px] font-semibold text-amber-200">
          En preparación
        </p>

        {modulo.incluye.length > 0 && (
          <section className="flex flex-col gap-2 rounded-2xl bg-white/5 p-4">
            <h2 className="text-[14px] font-semibold text-white/60">Lo que tendrá</h2>
            <ul className="flex flex-col gap-2">
              {modulo.incluye.map((t) => (
                <li key={t} className="flex items-start gap-2 text-[15px] text-white/85">
                  <span className="mt-0.5 shrink-0 text-emerald-300">
                    <IconoCheck />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </section>
        )}

        {modulo.id === "clips" && (
          <section className="flex flex-col gap-3 rounded-2xl bg-emerald-500/10 p-4 ring-1 ring-emerald-400/20">
            <h2 className="text-[14px] font-semibold text-emerald-200">Ya disponible</h2>
            <p className="text-[15px] text-white/80">
              Abre un vídeo del partido o una imagen a pantalla completa, páusalo, avanza fotograma
              a fotograma y dibuja encima.
            </p>
            <SelectorMedia alError={setError}>
              {(abrir) => (
                <Boton variante="principal" onClick={abrir} className="w-fit">
                  <IconoMedia />
                  Abrir vídeo o imagen
                </Boton>
              )}
            </SelectorMedia>
            {error && <p className="text-[13px] text-red-200">{error}</p>}
          </section>
        )}

        <p className="text-[13px] text-white/45">
          Esta sección se irá construyendo paso a paso. La pizarra sigue funcionando igual.
        </p>
      </div>
    </div>
  );
}
