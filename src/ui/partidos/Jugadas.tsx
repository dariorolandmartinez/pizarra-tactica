"use client";

import { useState } from "react";
import { resumenDeGrupo } from "@/core/analista/grupo";
import { filtrarJugadas, filtroVacio, interpretarBusqueda } from "@/core/partidos/buscar";
import type { Evento, Partido } from "@/core/partidos/partido";
import { ANTES_S, DESPUES_S, ListaJugadas } from "./accionesJugadas";
import { claseEntrada } from "./comun";

const EJEMPLOS = [
  "salidas de balón",
  "robos antes de 3 segundos",
  "pérdidas",
  "salidas de balón con conducción",
  "recuperaciones en campo rival",
  "tiros en contra",
];

/** Buscador de jugadas, verlas en el vídeo y guardarlas como clips en la carpeta del partido. */
export function Jugadas({
  partido,
  eventos,
  alBorrar,
  alCambiar,
}: {
  partido: Partido;
  eventos: readonly Evento[];
  alBorrar: (id: string) => void;
  alCambiar: (e: Evento) => void;
}) {
  const [texto, setTexto] = useState("");
  const filtro = interpretarBusqueda(texto);
  const lista = filtrarJugadas(eventos, filtro).filter((e) => !e.tipo.startsWith("posesion"));
  const resumenGrupo = !filtroVacio(filtro) && texto ? resumenDeGrupo(lista, eventos) : [];

  return (
    <div className="flex flex-col gap-3" data-testid="jugadas">
      <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
        ¿Qué jugadas quieres? (la IA las separa en clips)
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          aria-label="Buscar jugadas"
          placeholder="Ej.: guárdame las salidas de balón de la 1ª parte"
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
      {resumenGrupo.length > 0 && (
        <section
          className="flex flex-col gap-1 rounded-2xl bg-amber-400/10 p-3 ring-1 ring-amber-300/25"
          data-testid="resumen-grupo"
        >
          <h3 className="text-[14px] font-semibold text-amber-200">
            Lo que se repite en estas jugadas
          </h3>
          {resumenGrupo.map((l) => (
            <p key={l} className="text-[14px] text-white/85">
              {l}
            </p>
          ))}
          <p className="text-[12px] text-white/50">
            Añade etiquetas a cada jugada (por ejemplo «central conduce») y aquí verás cómo acaban.
          </p>
        </section>
      )}
      <ListaJugadas partido={partido} jugadas={lista} alBorrar={alBorrar} alCambiar={alCambiar} />
      <p className="text-[12px] text-white/45">
        Cada clip va de {ANTES_S} s antes a {DESPUES_S} s después de la jugada. «Ver» la abre en el
        visor con el inicio y el fin ya marcados, para dibujar y guardarla a tu gusto.
      </p>
    </div>
  );
}
