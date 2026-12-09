"use client";

import { useEffect, useState } from "react";
import type { Evento, Partido } from "@/core/partidos/partido";
import {
  borrarEvento,
  eventosDe,
  guardarEvento,
  listarPartidos,
  todosLosEventos,
} from "@/storage/partidos";
import { anotarDescartada } from "@/storage/vision";
import { Boton } from "../Boton";
import { IconoAsistente } from "../iconos";
import { claseEntrada, fechaCorta } from "../partidos/comun";
import { Jugadas } from "../partidos/Jugadas";
import { navegar } from "../rutas";

const sinTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * «Crear clips con IA» en la sección de clips: elige el partido (o lo nombra en la frase:
 * «salidas de balón contra Maracena»), busca las jugadas que ha sacado la IA del vídeo y las que
 * se marcaron a mano, enseña lo que se repite y las guarda como clips en una carpeta con el
 * nombre de la búsqueda.
 */
export function ClipsConIA() {
  const [partidos, setPartidos] = useState<Partido[] | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [eventos, setEventos] = useState<Evento[]>([]);

  useEffect(() => {
    // Por defecto, el partido más reciente que ya tiene jugadas.
    void Promise.all([listarPartidos(), todosLosEventos()]).then(([ps, ev]) => {
      const conJugadas = new Set(ev.map((e) => e.partidoId));
      setPartidos(ps);
      setId((actual) => actual ?? (ps.find((p) => conJugadas.has(p.id)) ?? ps[0])?.id ?? null);
    });
  }, []);

  useEffect(() => {
    if (!id) return;
    let vivo = true;
    void eventosDe(id).then((ev) => {
      if (vivo) setEventos(ev);
    });
    return () => {
      vivo = false;
    };
  }, [id]);

  const partido = partidos?.find((p) => p.id === id) ?? null;

  // Si la frase nombra a un rival («… contra Maracena»), se elige ese partido.
  const porRival = (texto: string) => {
    const t = sinTildes(texto);
    const encontrado = partidos?.find(
      (p) => p.rival.trim().length >= 3 && t.includes(sinTildes(p.rival.trim())),
    );
    if (encontrado && encontrado.id !== id) setId(encontrado.id);
  };

  return (
    <section
      className="flex flex-col gap-3 rounded-2xl bg-amber-400/8 p-4 ring-1 ring-amber-300/25"
      data-testid="clips-con-ia"
    >
      <div className="flex items-center gap-2">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-400 text-slate-950">
          <IconoAsistente />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold">Crear clips con IA</h2>
          <p className="text-[12px] text-white/60">
            Dile qué jugadas quieres («salidas de balón», «robos antes de 3 segundos»…) y las separa
            en clips del partido.
          </p>
        </div>
      </div>

      {partidos === null ? null : partidos.length === 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-[14px] text-white/70">
          <span className="mr-auto">
            Primero crea un partido, elige su vídeo y pulsa «Analizar con IA».
          </span>
          <Boton onClick={() => navegar({ vista: "modulo", modulo: "partidos" })}>
            Ir a partidos
          </Boton>
        </div>
      ) : (
        <>
          <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
            Partido
            <select
              value={id ?? ""}
              onChange={(e) => setId(e.target.value)}
              className={claseEntrada}
              aria-label="Partido de los clips"
            >
              {partidos.map((p) => (
                <option key={p.id} value={p.id}>
                  vs {p.rival} · {fechaCorta(p.fecha)}
                </option>
              ))}
            </select>
          </label>
          {partido && eventos.length === 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 p-3 text-[14px] text-white/70">
              <span className="mr-auto">
                Este partido aún no tiene jugadas: ábrelo, elige el vídeo y pulsa «Analizar con IA».
              </span>
              <Boton onClick={() => navegar({ vista: "partido", id: partido.id })}>
                Abrir el partido
              </Boton>
            </div>
          )}
          {partido && (
            <Jugadas
              partido={partido}
              eventos={eventos}
              alTexto={porRival}
              ignorar={partidos.map((p) => p.rival)}
              alBorrar={(idEvento) => {
                const e = eventos.find((x) => x.id === idEvento);
                if (e?.fuente === "ia") void anotarDescartada(partido.id, e);
                setEventos((xs) => xs.filter((x) => x.id !== idEvento));
                void borrarEvento(idEvento);
              }}
              alCambiar={(e) => {
                setEventos((xs) => xs.map((x) => (x.id === e.id ? e : x)));
                void guardarEvento(e);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
