"use client";

import { useEffect, useState } from "react";
import { textoDuracion, type Carpeta } from "@/core/clips/clip";
import { formatoTiempo } from "@/core/geometry/anotaciones";
import { listarCarpetas } from "@/storage/clips";
import { leerAjuste } from "@/storage/db";
import { Boton } from "../Boton";

export type DestinoClip = { id: string } | { nueva: string } | null;

const NUEVA = "__nueva__";
const SIN = "__sin__";

/** Nombre y carpeta del clip antes de guardarlo (dentro del visor, por encima del vídeo). */
export function DialogoGuardarClip({
  tramo,
  nombreInicial,
  progreso,
  alCancelar,
  alGuardar,
  carpetaSugerida,
}: {
  tramo: { inicio: number; fin: number };
  nombreInicial: string;
  /** null = sin empezar; 0–1 = guardando. */
  progreso: number | null;
  alCancelar: () => void;
  alGuardar: (nombre: string, destino: DestinoClip) => void;
  /** Carpeta que se propone (la del partido de la jugada); se crea si no existe. */
  carpetaSugerida?: string;
}) {
  const [nombre, setNombre] = useState(nombreInicial);
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]);
  const [eleccion, setEleccion] = useState<string>(SIN);
  const [nuevaCarpeta, setNuevaCarpeta] = useState("");
  const guardando = progreso !== null;

  useEffect(() => {
    void Promise.all([listarCarpetas(), leerAjuste<string | null>("ultimaCarpetaClip", null)]).then(
      ([lista, ultima]) => {
        setCarpetas(lista);
        if (carpetaSugerida) {
          const existente = lista.find((c) => c.nombre === carpetaSugerida);
          if (existente) setEleccion(existente.id);
          else {
            setEleccion(NUEVA);
            setNuevaCarpeta(carpetaSugerida);
          }
        } else if (ultima && lista.some((c) => c.id === ultima)) setEleccion(ultima);
        else if (lista.length === 0) setEleccion(SIN);
      },
    );
  }, [carpetaSugerida]);

  const destino = (): DestinoClip =>
    eleccion === SIN ? null : eleccion === NUEVA ? { nueva: nuevaCarpeta } : { id: eleccion };
  const valido = nombre.trim() !== "" && (eleccion !== NUEVA || nuevaCarpeta.trim() !== "");

  return (
    <div
      className="absolute inset-0 z-20 flex items-end justify-center bg-black/60 p-2 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Guardar clip"
    >
      <form
        className="flex w-[min(460px,100%)] flex-col gap-4 rounded-3xl bg-slate-900 p-5 shadow-2xl ring-1 ring-white/10"
        onSubmit={(e) => {
          e.preventDefault();
          if (valido && !guardando) alGuardar(nombre.trim(), destino());
        }}
      >
        <div>
          <h2 className="text-lg font-semibold">Guardar clip</h2>
          <p className="text-[13px] text-white/60">
            Del {formatoTiempo(tramo.inicio)} al {formatoTiempo(tramo.fin)} (
            {textoDuracion(tramo.fin - tramo.inicio)}). Se guarda en la app con sus dibujos.
          </p>
        </div>
        <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
          Nombre
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            disabled={guardando}
            autoFocus
            className="min-h-11 rounded-xl bg-white/10 px-3 text-[16px] text-white focus:outline-2 focus:outline-amber-400"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
          Carpeta
          <select
            value={eleccion}
            onChange={(e) => setEleccion(e.target.value)}
            disabled={guardando}
            className="min-h-11 rounded-xl bg-white/10 px-3 text-[15px] text-white focus:outline-2 focus:outline-amber-400"
          >
            <option value={SIN} className="bg-slate-900">
              Sin carpeta
            </option>
            {carpetas.map((c) => (
              <option key={c.id} value={c.id} className="bg-slate-900">
                {c.nombre}
              </option>
            ))}
            <option value={NUEVA} className="bg-slate-900">
              + Nueva carpeta…
            </option>
          </select>
        </label>
        {eleccion === NUEVA && (
          <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
            Nombre de la carpeta nueva
            <input
              value={nuevaCarpeta}
              onChange={(e) => setNuevaCarpeta(e.target.value)}
              disabled={guardando}
              placeholder="Ej.: Pack Partido Maracena"
              className="min-h-11 rounded-xl bg-white/10 px-3 text-[16px] text-white placeholder:text-white/35 focus:outline-2 focus:outline-amber-400"
            />
          </label>
        )}
        {guardando && (
          <div className="flex flex-col gap-1.5" role="status">
            <span className="text-[13px] text-white/70">
              Guardando clip… {Math.round(progreso * 100)} %
            </span>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-amber-400 transition-[width]"
                style={{ width: `${Math.round(progreso * 100)}%` }}
              />
            </div>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Boton variante="fantasma" onClick={alCancelar} disabled={guardando}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="principal" disabled={!valido || guardando}>
            Guardar clip
          </Boton>
        </div>
      </form>
    </div>
  );
}
