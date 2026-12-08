"use client";

import { useRef, useState } from "react";
import { resumenDeGrupo } from "@/core/analista/grupo";
import {
  filtrarJugadas,
  filtroVacio,
  interpretarBusqueda,
  nombreDeFiltro,
} from "@/core/partidos/buscar";
import type { Evento, Partido } from "@/core/partidos/partido";
import { ANTES_S, DESPUES_S, ListaJugadas } from "./accionesJugadas";
import { escuchar, vozDisponible } from "@/input/voz";
import { IconoMicrofono } from "../iconos";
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
  alTexto,
}: {
  partido: Partido;
  eventos: readonly Evento[];
  alBorrar: (id: string) => void;
  alCambiar: (e: Evento) => void;
  /** Cada vez que cambia la frase (en Clips sirve para elegir el partido por el rival). */
  alTexto?: (texto: string) => void;
}) {
  const [texto, setTextoLocal] = useState("");
  const [escuchando, setEscuchando] = useState(false);
  const parar = useRef<(() => void) | null>(null);
  const hayVoz = vozDisponible();
  const setTexto = (t: string) => {
    setTextoLocal(t);
    alTexto?.(t);
  };
  const filtro = interpretarBusqueda(texto);
  const lista = filtrarJugadas(eventos, filtro).filter((e) => !e.tipo.startsWith("posesion"));
  const conFiltro = !filtroVacio(filtro) && texto.trim() !== "";
  const resumenGrupo = conFiltro ? resumenDeGrupo(lista, eventos) : [];
  // Los clips de una búsqueda van a su propia carpeta: «Salidas de balón · vs Maracena».
  const carpeta = conFiltro ? `${nombreDeFiltro(filtro)} · vs ${partido.rival}` : undefined;

  const dictar = () => {
    if (escuchando) {
      parar.current?.();
      return;
    }
    setEscuchando(true);
    parar.current = escuchar(setTexto, () => {
      setEscuchando(false);
      parar.current = null;
    });
  };

  return (
    <div className="flex flex-col gap-3" data-testid="jugadas">
      <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
        ¿Qué jugadas quieres? (la IA las separa en clips)
        <span className="flex gap-2">
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Buscar jugadas"
            placeholder="Ej.: guárdame las salidas de balón de la 1ª parte"
            className={`${claseEntrada} min-w-0 flex-1`}
          />
          {hayVoz && (
            <button
              type="button"
              onClick={dictar}
              aria-label={escuchando ? "Parar dictado" : "Decirlo con la voz"}
              aria-pressed={escuchando}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
                escuchando ? "animate-pulse bg-red-500" : "bg-white/10 hover:bg-white/15"
              }`}
            >
              <IconoMicrofono />
            </button>
          )}
        </span>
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
        {conFiltro && " encontradas"}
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
      <ListaJugadas
        partido={partido}
        jugadas={lista}
        alBorrar={alBorrar}
        alCambiar={alCambiar}
        carpeta={carpeta}
      />
      <p className="text-[12px] text-white/45">
        Cada clip va de {ANTES_S} s antes a {DESPUES_S} s después de la jugada y se guarda en una
        carpeta con el nombre de la búsqueda. «Ver» la abre en el visor con el inicio y el fin ya
        marcados, para dibujar y guardarla a tu gusto.
      </p>
    </div>
  );
}
