"use client";

import { useRef, useState } from "react";
import { resumenDeGrupo } from "@/core/analista/grupo";
import {
  entenderBusqueda,
  filtrarJugadas,
  filtroVacio,
  nombreDeFiltro,
  type FiltroJugadas,
} from "@/core/partidos/buscar";
import type { Evento, Partido } from "@/core/partidos/partido";
import { ANTES_S, DESPUES_S, ListaJugadas } from "./accionesJugadas";
import { escuchar, vozDisponible } from "@/input/voz";
import { IconoMicrofono } from "../iconos";
import { claseEntrada } from "./comun";

/** Buscador de jugadas, verlas en el vídeo y guardarlas como clips en la carpeta del partido. */
export function Jugadas({
  partido,
  eventos,
  alBorrar,
  alCambiar,
  alTexto,
  ignorar = [],
}: {
  partido: Partido;
  eventos: readonly Evento[];
  alBorrar: (id: string) => void;
  alCambiar: (e: Evento) => void;
  /** Cada vez que cambia la frase (en Clips sirve para elegir el partido por el rival). */
  alTexto?: (texto: string) => void;
  /** Palabras que no son parte de la búsqueda (nombres de rivales). */
  ignorar?: readonly string[];
}) {
  const [texto, setTextoLocal] = useState("");
  const [escuchando, setEscuchando] = useState(false);
  const parar = useRef<(() => void) | null>(null);
  const hayVoz = vozDisponible();
  const setTexto = (t: string) => {
    setTextoLocal(t);
    alTexto?.(t);
  };
  const { filtro, sinEntender } = entenderBusqueda(texto, [partido.rival, ...ignorar]);
  const conFiltro = !filtroVacio(filtro) && texto.trim() !== "";
  const buscar = (f: FiltroJugadas) =>
    filtrarJugadas(eventos, f).filter((e) => !e.tipo.startsWith("posesion"));
  // Nunca un «0» sin explicación: si nada lleva esa etiqueta, se enseñan las demás; y las que
  // no tienen campo marcado (la IA no lo sabe) se enseñan también cuando se pide un campo.
  let efectivo: FiltroJugadas = filtro;
  let sinEtiqueta = false;
  if (filtro.etiquetas && buscar(filtro).length === 0) {
    const { etiquetas: _e, ...resto } = filtro;
    void _e;
    if (buscar(resto).length > 0) {
      efectivo = resto;
      sinEtiqueta = true;
    }
  }
  const conCampo = buscar(efectivo);
  let sinZona: Evento[] = [];
  if (efectivo.zona) {
    const { zona: _z, ...resto } = efectivo;
    void _z;
    sinZona = buscar(resto).filter((e) => !e.zona);
  }
  const lista = [...conCampo, ...sinZona];
  const resumenGrupo = conFiltro ? resumenDeGrupo(lista, eventos) : [];
  // Los clips de una búsqueda van a su propia carpeta: «Salidas de balón · vs Maracena».
  const carpeta = conFiltro ? `${nombreDeFiltro(efectivo)} · vs ${partido.rival}` : undefined;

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
        ¿Qué jugadas quieres? Escríbelo con tus palabras
        <span className="flex gap-2">
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Buscar jugadas"
            placeholder="Escribe o di lo que quieras: «salidas de balón con conducción en campo rival»"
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
      {texto.trim() !== "" && (
        <p className="text-[13px] text-white/60" data-testid="entendido">
          {conFiltro ? (
            <>
              He entendido: <b className="text-white/90">{nombreDeFiltro(filtro)}</b>
            </>
          ) : (
            "No he entendido qué jugadas quieres."
          )}
          {sinEntender.length > 0 &&
            ` · No sé qué es: ${sinEntender.map((w) => `«${w}»`).join(", ")}.`}
        </p>
      )}
      <p className="text-[14px] text-white/60" data-testid="cuenta-jugadas">
        {lista.length} {lista.length === 1 ? "jugada" : "jugadas"}
        {conFiltro && (lista.length === 1 ? " encontrada" : " encontradas")}
      </p>
      {sinEtiqueta && (
        <p
          className="rounded-2xl bg-sky-500/10 p-3 text-[14px] ring-1 ring-sky-400/25"
          data-testid="aviso-sin-etiqueta"
        >
          Ninguna está marcada como «{filtro.etiquetas!.join(" y ")}»: la IA todavía no distingue
          eso en el vídeo. Te enseño todas; ponles la etiqueta a las que lo sean y la próxima vez te
          las separo.
        </p>
      )}
      {sinZona.length > 0 && (
        <p
          className="rounded-2xl bg-sky-500/10 p-3 text-[14px] ring-1 ring-sky-400/25"
          data-testid="aviso-sin-zona"
        >
          {sinZona.length === 1 ? "1 no tiene" : `${sinZona.length} no tienen`} el campo marcado (la
          IA no sabe en qué campo pasó): te {sinZona.length === 1 ? "la" : "las"} enseño también.
          Márcale «Campo propio» o «Campo rival» y la próxima vez se separan solas.
        </p>
      )}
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
