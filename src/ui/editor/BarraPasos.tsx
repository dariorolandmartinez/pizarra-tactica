"use client";

import { duracionTransicion } from "@/core/engine/animacion";
import { anadirPaso, borrarPaso, cambiarDuracionPaso } from "@/core/model/operaciones";
import { usePizarra } from "@/store/pizarra";
import { IconoAnadir, IconoBorrar, IconoPlay, IconoReloj, IconoStop } from "../iconos";

const DURACIONES = [0.5, 1, 1.5, 2, 3] as const;

function formatoSegundos(s: number, decimales = 1): string {
  return `${s.toLocaleString("es", { maximumFractionDigits: decimales })} s`;
}

/** Línea de pasos de la animación: reproducir, ir a un paso, añadir, duración y borrar. */
export function BarraPasos() {
  const pasos = usePizarra((s) => s.doc.pasos);
  const pasoActual = usePizarra((s) => s.pasoActual);
  const reproduciendo = usePizarra((s) => s.reproduciendo);
  const { aplicar, fijarPaso, fijarReproduciendo } = usePizarra.getState();
  const paso = pasos[pasoActual];
  const hayAnimacion = pasos.length > 1;

  const anadir = () => {
    const { doc, pasoActual: actual } = usePizarra.getState();
    const { receta, indice } = anadirPaso(doc, actual);
    aplicar(receta, null);
    fijarPaso(indice);
  };

  const siguienteDuracion = () => {
    if (!paso) return;
    const i = DURACIONES.findIndex((d) => d >= paso.duracion - 1e-6);
    const nueva = DURACIONES[(i + 1) % DURACIONES.length] ?? 1.5;
    aplicar(cambiarDuracionPaso(pasoActual, nueva));
  };

  return (
    <div
      data-testid="barra-pasos"
      className="pointer-events-auto flex w-full max-w-[min(100%,1100px)] items-center gap-1 rounded-2xl bg-slate-950/90 p-1.5 shadow-2xl ring-1 ring-white/10 backdrop-blur sm:w-auto"
    >
      <button
        type="button"
        onClick={() => fijarReproduciendo(!reproduciendo)}
        disabled={!hayAnimacion && !reproduciendo}
        aria-label={reproduciendo ? "Detener" : "Reproducir"}
        title={hayAnimacion ? undefined : "Añade un paso para animar"}
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors disabled:opacity-35 ${
          reproduciendo ? "bg-red-500 text-white" : "bg-amber-400 text-white active:bg-amber-300"
        }`}
      >
        {reproduciendo ? <IconoStop /> : <IconoPlay />}
      </button>

      <div
        className="flex min-w-0 flex-1 touch-pan-x items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none]"
        role="tablist"
        aria-label="Pasos"
      >
        {pasos.map((p, i) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={i === pasoActual}
            aria-label={`Paso ${i + 1}`}
            disabled={reproduciendo}
            onClick={() => fijarPaso(i)}
            className={`grid h-10 min-w-10 shrink-0 place-items-center rounded-xl px-2 text-[15px] font-bold tabular-nums transition-colors disabled:opacity-50 ${
              i === pasoActual
                ? "bg-white text-slate-950"
                : "bg-white/10 text-white hover:bg-white/15 active:bg-white/25"
            }`}
          >
            {i + 1}
          </button>
        ))}
        <button
          type="button"
          onClick={anadir}
          disabled={reproduciendo}
          aria-label="Añadir paso"
          className="flex h-10 shrink-0 items-center gap-1 rounded-xl border border-dashed border-white/35 px-2.5 text-[14px] font-semibold text-white/90 hover:bg-white/10 active:bg-white/20 disabled:opacity-50"
        >
          <IconoAnadir />
          <span>Paso</span>
        </button>
        {!hayAnimacion && (
          <span className="hidden shrink-0 pl-1 text-[13px] text-white/50 md:inline">
            Añade pasos y mueve los jugadores en cada uno para animar
          </span>
        )}
      </div>

      {hayAnimacion && paso && (
        <div className="flex shrink-0 items-center gap-0.5 border-l border-white/15 pl-1">
          {pasoActual > 0 && (
            <button
              type="button"
              onClick={siguienteDuracion}
              disabled={reproduciendo}
              aria-label={`Duración del movimiento hasta el paso ${pasoActual + 1}: ${formatoSegundos(paso.duracion)}`}
              title="Duración del movimiento hasta este paso"
              className="flex h-10 items-center gap-1 rounded-xl px-2 text-[13px] font-semibold text-white/90 tabular-nums hover:bg-white/10 active:bg-white/20 disabled:opacity-50"
            >
              <IconoReloj />
              {formatoSegundos(paso.duracion)}
              {duracionTransicion(paso) > paso.duracion + 0.01 && (
                // Alguien sale tarde o tarda más: el paso dura hasta que llega el último.
                <span
                  className="hidden text-[11px] font-normal text-white/55 sm:inline"
                  data-testid="duracion-real"
                >
                  (hasta {formatoSegundos(duracionTransicion(paso), 2)})
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              aplicar(borrarPaso(pasoActual), null);
              fijarPaso(Math.max(0, pasoActual - 1));
            }}
            disabled={reproduciendo}
            aria-label={`Borrar paso ${pasoActual + 1}`}
            className="grid h-10 w-10 place-items-center rounded-xl text-red-300 hover:bg-red-500/20 active:bg-red-500/30 disabled:opacity-50"
          >
            <IconoBorrar />
          </button>
        </div>
      )}
    </div>
  );
}
