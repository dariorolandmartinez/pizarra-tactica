"use client";

import { alertas, porDorsal, resumen, tramos, type Resumen } from "@/core/partidos/estadisticas";
import { minuto, type Evento, type Partido } from "@/core/partidos/partido";

const coma = (n: number) => String(n).replace(".", ",");

function Fila({ nombre, valores }: { nombre: string; valores: readonly string[] }) {
  return (
    <tr className="border-t border-white/8">
      <th scope="row" className="py-2 pr-3 text-left text-[14px] font-medium text-white/75">
        {nombre}
      </th>
      {valores.map((v, i) => (
        <td key={i} className="py-2 text-center text-[15px] font-semibold tabular-nums">
          {v}
        </td>
      ))}
    </tr>
  );
}

/** Panel de estadísticas del partido: 1ª, 2ª y total, avisos, tramos y por jugador. */
export function Estadisticas({
  partido,
  eventos,
}: {
  partido: Partido;
  eventos: readonly Evento[];
}) {
  if (eventos.length === 0) {
    return (
      <div className="rounded-3xl bg-white/5 p-8 text-center text-[15px] text-white/60">
        Aún no hay jugadas. Etiquétalas en «Etiquetar» y aquí verás las estadísticas.
      </div>
    );
  }
  const r: [Resumen, Resumen, Resumen] = [
    resumen(partido, eventos, 1),
    resumen(partido, eventos, 2),
    resumen(partido, eventos),
  ];
  const col = (f: (x: Resumen) => string) => r.map(f);
  const avisos = alertas(partido, eventos);
  const ts = tramos(partido, eventos);
  const jugadores = porDorsal(eventos);
  const nombre = new Map(partido.convocatoria.map((c) => [c.dorsal, c.nombre]));
  const maxPerdidas = Math.max(1, ...ts.map((t) => t.conteo.perdida));

  return (
    <div className="flex flex-col gap-5" data-testid="estadisticas">
      {avisos.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl bg-amber-400/10 p-4 ring-1 ring-amber-300/25">
          <h3 className="text-[14px] font-semibold text-amber-200">Avisos</h3>
          <ul className="flex flex-col gap-1.5" data-testid="avisos">
            {avisos.map((a) => (
              <li key={a} className="text-[14px] text-white/85">
                • {a}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="overflow-x-auto rounded-2xl bg-white/5 p-3">
        <table className="w-full min-w-[420px]">
          <thead>
            <tr className="text-[12px] tracking-wide text-white/50 uppercase">
              <th className="text-left font-semibold"> </th>
              <th className="font-semibold">1ª parte</th>
              <th className="font-semibold">2ª parte</th>
              <th className="font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            <Fila nombre="Goles" valores={col((x) => `${x.goles.nosotros}–${x.goles.rival}`)} />
            <Fila
              nombre="Posesión estimada"
              valores={col((x) => (x.posesion === null ? "—" : `${x.posesion} %`))}
            />
            <Fila
              nombre="Tiros (a puerta)"
              valores={col((x) => `${x.tiros.nosotros.total} (${x.tiros.nosotros.aPuerta})`)}
            />
            <Fila
              nombre="Tiros en contra (a puerta)"
              valores={col((x) => `${x.tiros.rival.total} (${x.tiros.rival.aPuerta})`)}
            />
            <Fila nombre="Paradas de nuestro portero" valores={col((x) => String(x.paradas))} />
            <Fila
              nombre="Córners a favor / en contra"
              valores={col((x) => `${x.corners.nosotros} / ${x.corners.rival}`)}
            />
            <Fila
              nombre="Pérdidas (campo propio / rival)"
              valores={col(
                (x) => `${x.perdidas.total} (${x.perdidas.propio} / ${x.perdidas.rival})`,
              )}
            />
            <Fila
              nombre="Recuperaciones (campo propio / rival)"
              valores={col(
                (x) =>
                  `${x.recuperaciones.total} (${x.recuperaciones.propio} / ${x.recuperaciones.rival})`,
              )}
            />
            <Fila
              nombre="Recuperación tras pérdida (media)"
              valores={col((x) =>
                x.recuperacionMedia === null ? "—" : `${coma(x.recuperacionMedia)} s`,
              )}
            />
            <Fila
              nombre="Balones largos nuestros / del rival"
              valores={col((x) => `${x.balonesLargos.nosotros} / ${x.balonesLargos.rival}`)}
            />
          </tbody>
        </table>
        <p className="mt-2 text-[12px] text-white/45">
          La posesión se estima con las jugadas que cambian el balón (pérdida, recuperación, «balón
          nuestro/suyo», goles, saques). Los pases no se cuentan uno a uno: los fallados quedan como
          pérdidas.
        </p>
      </section>

      {ts.length > 0 && (
        <section className="overflow-x-auto rounded-2xl bg-white/5 p-3">
          <h3 className="mb-2 text-[14px] font-semibold text-white/75">Por tramos de 10 minutos</h3>
          <table className="w-full min-w-[420px]">
            <thead>
              <tr className="text-[12px] tracking-wide text-white/50 uppercase">
                <th className="text-left font-semibold">Tramo</th>
                <th className="font-semibold">Pérdidas</th>
                <th className="font-semibold">Recup.</th>
                <th className="font-semibold">Tiros</th>
                <th className="font-semibold">En contra</th>
              </tr>
            </thead>
            <tbody>
              {ts.map((t) => (
                <tr key={`${t.parte}-${t.desde}`} className="border-t border-white/8 text-[14px]">
                  <th scope="row" className="py-1.5 pr-2 text-left font-medium text-white/75">
                    {t.parte}ª · {minuto(t.desde)}–{minuto(t.hasta)}
                  </th>
                  <td className="py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 text-right font-semibold tabular-nums">
                        {t.conteo.perdida}
                      </span>
                      <span
                        className="h-2 rounded-full bg-red-400/70"
                        style={{ width: `${(t.conteo.perdida / maxPerdidas) * 64}px` }}
                      />
                    </div>
                  </td>
                  <td className="py-1.5 text-center tabular-nums">{t.conteo.recuperacion}</td>
                  <td className="py-1.5 text-center tabular-nums">
                    {t.conteo.gol + t.conteo.tiroPuerta + t.conteo.tiroFuera}
                  </td>
                  <td className="py-1.5 text-center tabular-nums">
                    {t.conteo.golRival + t.conteo.parada + t.conteo.tiroRivalFuera}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {jugadores.length > 0 && (
        <section className="overflow-x-auto rounded-2xl bg-white/5 p-3">
          <h3 className="mb-2 text-[14px] font-semibold text-white/75">Por jugador</h3>
          <table className="w-full min-w-[520px]" data-testid="por-jugador">
            <thead>
              <tr className="text-[12px] tracking-wide text-white/50 uppercase">
                <th className="text-left font-semibold">Dorsal</th>
                <th className="font-semibold">Goles</th>
                <th className="font-semibold">Tiros</th>
                <th className="font-semibold">Pérdidas (P/R)</th>
                <th className="font-semibold">Recup. (P/R)</th>
                <th className="font-semibold">B. largos</th>
                <th className="font-semibold">Paradas</th>
              </tr>
            </thead>
            <tbody>
              {jugadores.map((j) => (
                <tr
                  key={j.dorsal}
                  className="border-t border-white/8 text-center text-[14px] tabular-nums"
                >
                  <th scope="row" className="py-1.5 text-left font-semibold">
                    #{j.dorsal}{" "}
                    <span className="font-normal text-white/60">{nombre.get(j.dorsal)}</span>
                  </th>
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
        </section>
      )}
    </div>
  );
}
