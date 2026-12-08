"use client";

import { useEffect, useState } from "react";
import type { Evento, Partido } from "@/core/partidos/partido";
import { listarPartidos, todosLosEventos } from "@/storage/partidos";
import { Boton } from "../Boton";
import { navegar } from "../rutas";
import { AnalistaChat } from "./AnalistaChat";

/** «Analista IA» en el menú: preguntas sobre todos los partidos o uno. */
export function ModuloAnalista() {
  const [datos, setDatos] = useState<{ partidos: Partido[]; eventos: Evento[] } | null>(null);
  useEffect(() => {
    void Promise.all([listarPartidos(), todosLosEventos()]).then(([partidos, eventos]) =>
      setDatos({ partidos, eventos }),
    );
  }, []);
  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid="modulo-analista"
    >
      <div className="mx-auto flex w-full max-w-[900px] flex-col gap-4 px-3 py-4 sm:px-5">
        <h1 className="hidden text-[26px] leading-tight font-bold tracking-tight md:block">
          Analista IA
        </h1>
        {datos && datos.partidos.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-white/5 p-8 text-center text-[15px] text-white/65">
            El analista trabaja con los partidos que etiquetas. Crea uno en «Partidos y
            estadísticas».
            <Boton
              variante="principal"
              onClick={() => navegar({ vista: "modulo", modulo: "partidos" })}
            >
              Ir a partidos
            </Boton>
          </div>
        ) : (
          datos && (
            <AnalistaChat
              partidos={datos.partidos}
              eventos={datos.eventos}
              partidoInicial={null}
              conSelector
            />
          )
        )}
      </div>
    </div>
  );
}
