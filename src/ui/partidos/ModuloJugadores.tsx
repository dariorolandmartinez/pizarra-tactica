"use client";

import { useEffect, useState } from "react";
import { porDorsal } from "@/core/partidos/estadisticas";
import { minutosPorJugador, type MinutosJugador } from "@/core/partidos/minutos";
import type { Evento, Partido } from "@/core/partidos/partido";
import { listarPartidos, todosLosEventos } from "@/storage/partidos";
import { fechaCorta } from "./comun";

/** «Jugadores»: lo que ha hecho cada dorsal, en todos los partidos o en uno. */
export function ModuloJugadores() {
  const [partidos, setPartidos] = useState<Partido[]>([]);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [filtro, setFiltro] = useState<string>("todos");

  useEffect(() => {
    void Promise.all([listarPartidos(), todosLosEventos()]).then(([ps, ev]) => {
      setPartidos(ps);
      setEventos(ev);
    });
  }, []);

  const elegidos = filtro === "todos" ? partidos : partidos.filter((p) => p.id === filtro);
  const ids = new Set(elegidos.map((p) => p.id));
  const filas = porDorsal(eventos.filter((e) => ids.has(e.partidoId)));
  // Nombre: el de la convocatoria más reciente que lo tenga.
  const nombre = new Map<number, string>();
  for (const p of [...partidos].reverse()) {
    for (const c of p.convocatoria) if (c.nombre) nombre.set(c.dorsal, c.nombre);
  }
  const convocado = (dorsal: number) =>
    elegidos.filter((p) => p.convocatoria.some((c) => c.dorsal === dorsal)).length;
  // Minutos y lo que pasó con cada uno en el campo (sumado en los partidos elegidos).
  const minutos = new Map<number, MinutosJugador>();
  for (const p of elegidos) {
    for (const m of minutosPorJugador(
      p,
      eventos.filter((e) => e.partidoId === p.id),
    )) {
      const a = minutos.get(m.dorsal);
      minutos.set(
        m.dorsal,
        a
          ? {
              ...a,
              segundos: a.segundos + m.segundos,
              golesFavor: a.golesFavor + m.golesFavor,
              golesContra: a.golesContra + m.golesContra,
              perdidas: a.perdidas + m.perdidas,
              recuperaciones: a.recuperaciones + m.recuperaciones,
              tirosFavor: a.tirosFavor + m.tirosFavor,
              tirosContra: a.tirosContra + m.tirosContra,
            }
          : m,
      );
    }
  }
  const filasMinutos = [...minutos.values()]
    .filter((m) => m.segundos > 0)
    .sort((a, b) => b.segundos - a.segundos);

  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid="modulo-jugadores"
    >
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-3 py-4 sm:px-5">
        <h1 className="hidden text-[26px] leading-tight font-bold tracking-tight md:block">
          Jugadores
        </h1>
        <p className="text-[14px] text-white/60">
          Lo que ha hecho cada dorsal según las jugadas etiquetadas en «Partidos y estadísticas»
          (cuando le asignas el dorsal a la jugada).
        </p>
        <label className="flex flex-col gap-1.5 text-[14px] text-white/75 sm:w-80">
          Partido
          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            className="min-h-11 rounded-xl bg-white/10 px-3 text-[15px] text-white"
          >
            <option value="todos" className="bg-slate-900">
              Todos los partidos ({partidos.length})
            </option>
            {partidos.map((p) => (
              <option key={p.id} value={p.id} className="bg-slate-900">
                vs {p.rival} · {fechaCorta(p.fecha)}
              </option>
            ))}
          </select>
        </label>
        {filasMinutos.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="text-[16px] font-semibold">Minutos y con él en el campo</h2>
            <p className="text-[13px] text-white/55">
              Sale del 7 inicial y de los cambios (botón «Cambio»: sale el 5, entra el 12). Goles,
              tiros, pérdidas y recuperaciones son del equipo mientras él jugaba.
            </p>
            <div className="overflow-x-auto rounded-2xl bg-white/5 p-3">
              <table className="w-full min-w-[620px]" data-testid="tabla-minutos">
                <thead>
                  <tr className="text-[12px] tracking-wide text-white/50 uppercase">
                    <th className="text-left font-semibold">Jugador</th>
                    <th className="font-semibold">Minutos</th>
                    <th className="font-semibold">Goles (+/−)</th>
                    <th className="font-semibold">Tiros (+/−)</th>
                    <th className="font-semibold">Pérdidas</th>
                    <th className="font-semibold">Recup.</th>
                  </tr>
                </thead>
                <tbody>
                  {filasMinutos.map((m) => (
                    <tr
                      key={m.dorsal}
                      className="border-t border-white/8 text-center text-[15px] tabular-nums"
                    >
                      <th scope="row" className="py-2 text-left font-semibold">
                        #{m.dorsal}{" "}
                        <span className="font-normal text-white/60">{nombre.get(m.dorsal)}</span>
                      </th>
                      <td>{Math.round(m.segundos / 60)}</td>
                      <td>
                        {m.golesFavor}–{m.golesContra}
                      </td>
                      <td>
                        {m.tirosFavor}–{m.tirosContra}
                      </td>
                      <td>{m.perdidas}</td>
                      <td>{m.recuperaciones}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {filas.length === 0 ? (
          <div className="rounded-3xl bg-white/5 p-8 text-center text-[15px] text-white/60">
            Aún no hay jugadas con dorsal. Al etiquetar, toca el dorsal en «Última jugada».
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl bg-white/5 p-3">
            <table className="w-full min-w-[620px]" data-testid="tabla-jugadores">
              <thead>
                <tr className="text-[12px] tracking-wide text-white/50 uppercase">
                  <th className="text-left font-semibold">Jugador</th>
                  <th className="font-semibold">Convocado</th>
                  <th className="font-semibold">Goles</th>
                  <th className="font-semibold">Tiros</th>
                  <th className="font-semibold">Pérdidas (P/R)</th>
                  <th className="font-semibold">Recup. (P/R)</th>
                  <th className="font-semibold">B. largos</th>
                  <th className="font-semibold">Paradas</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((j) => (
                  <tr
                    key={j.dorsal}
                    className="border-t border-white/8 text-center text-[15px] tabular-nums"
                  >
                    <th scope="row" className="py-2 text-left font-semibold">
                      #{j.dorsal}{" "}
                      <span className="font-normal text-white/60">{nombre.get(j.dorsal)}</span>
                    </th>
                    <td>{convocado(j.dorsal)}</td>
                    <td>{j.conteo.gol}</td>
                    <td>{j.conteo.gol + j.conteo.tiroPuerta + j.conteo.tiroFuera}</td>
                    <td>
                      {j.conteo.perdida} ({j.perdidas.propio}/{j.perdidas.rival})
                    </td>
                    <td>
                      {j.conteo.recuperacion} ({j.recuperaciones.propio}/{j.recuperaciones.rival})
                    </td>
                    <td>{j.conteo.balonLargo}</td>
                    <td>{j.conteo.parada}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
