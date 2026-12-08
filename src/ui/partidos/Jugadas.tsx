"use client";

import { useState } from "react";
import { filtrarJugadas, filtroVacio, interpretarBusqueda } from "@/core/partidos/buscar";
import type { Evento, Partido } from "@/core/partidos/partido";
import { ANTES_S, DESPUES_S, ListaJugadas } from "./accionesJugadas";
import { claseEntrada } from "./comun";

const EJEMPLOS = [
  "pérdidas en campo propio",
  "recuperaciones en campo rival",
  "tiros en contra",
  "goles",
];

/** Buscador de jugadas, verlas en el vídeo y guardarlas como clips en la carpeta del partido. */
export function Jugadas({
  partido,
  eventos,
  alBorrar,
}: {
  partido: Partido;
  eventos: readonly Evento[];
  alBorrar: (id: string) => void;
}) {
  const [texto, setTexto] = useState("");
  const filtro = interpretarBusqueda(texto);
  const lista = filtrarJugadas(eventos, filtro).filter((e) => !e.tipo.startsWith("posesion"));

  return (
    <div className="flex flex-col gap-3" data-testid="jugadas">
      <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
        Buscar jugadas
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ej.: pérdidas en campo propio de la 2ª parte"
          className={claseEntrada}
        />
      </label>
      <div className="flex flex-wrap gap-1.5">
        {EJEMPLOS.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => setTexto(e)}
            className="rounded-full bg-white/6 px-3 py-1.5 text-[12px] text-white/75 hover:bg-white/12"
          >
            {e}
          </button>
        ))}
      </div>
      <p className="text-[14px] text-white/60" data-testid="cuenta-jugadas">
        {lista.length} {lista.length === 1 ? "jugada" : "jugadas"}
        {!filtroVacio(filtro) && texto && " encontradas"}
      </p>
      <ListaJugadas partido={partido} jugadas={lista} alBorrar={alBorrar} />
      <p className="text-[12px] text-white/45">
        Cada clip va de {ANTES_S} s antes a {DESPUES_S} s después de la jugada. «Ver» la abre en el
        visor con el inicio y el fin ya marcados, para dibujar y guardarla a tu gusto.
      </p>
    </div>
  );
}
