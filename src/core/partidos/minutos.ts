import { contar } from "./estadisticas";
import type { Evento, Parte, Partido } from "./partido";

/**
 * Minutos de cada jugador y lo que pasó con él en el campo, a partir del 7 inicial y de los
 * cambios («sale el 5, entra el 12»). La 2ª parte empieza con los que acabaron la 1ª.
 */
export interface MinutosJugador {
  readonly dorsal: number;
  readonly nombre: string;
  /** Segundos jugados. */
  readonly segundos: number;
  readonly golesFavor: number;
  readonly golesContra: number;
  /** Pérdidas y recuperaciones del equipo mientras él estaba en el campo. */
  readonly perdidas: number;
  readonly recuperaciones: number;
  readonly tirosFavor: number;
  readonly tirosContra: number;
}

/** Duración de la parte: la conocida o, si no, la última jugada marcada. */
function duracion(partido: Partido, eventos: readonly Evento[], parte: Parte): number {
  const d = partido.duracionParte[parte - 1];
  if (d) return d;
  return eventos.filter((e) => e.parte === parte).reduce((m, e) => Math.max(m, e.t), 0);
}

/** Tramos [desde, hasta) en el campo de cada dorsal, por parte. */
export function tramosEnCampo(
  partido: Partido,
  eventos: readonly Evento[],
): Map<number, { parte: Parte; desde: number; hasta: number }[]> {
  const tramos = new Map<number, { parte: Parte; desde: number; hasta: number }[]>();
  let enCampo = new Map<number, number>(); // dorsal → desde
  const titulares = partido.convocatoria.filter((c) => c.titular).map((c) => c.dorsal);
  for (const parte of [1, 2] as const) {
    const fin = duracion(partido, eventos, parte);
    if (parte === 1) enCampo = new Map(titulares.map((d) => [d, 0]));
    else enCampo = new Map([...enCampo.keys()].map((d) => [d, 0]));
    const cambios = eventos
      .filter((e) => e.parte === parte && e.tipo === "cambio")
      .sort((a, b) => a.t - b.t);
    const cerrar = (d: number, hasta: number) => {
      const desde = enCampo.get(d);
      if (desde === undefined) return;
      tramos.set(d, [...(tramos.get(d) ?? []), { parte, desde, hasta: Math.max(desde, hasta) }]);
      enCampo.delete(d);
    };
    for (const c of cambios) {
      if (c.dorsal !== undefined) cerrar(c.dorsal, c.t);
      if (c.entra !== undefined) enCampo.set(c.entra, c.t);
    }
    if (fin > 0)
      for (const d of [...enCampo.keys()]) {
        cerrar(d, fin);
        enCampo.set(d, 0); // sigue para la 2ª parte
      }
  }
  return tramos;
}

export function minutosPorJugador(partido: Partido, eventos: readonly Evento[]): MinutosJugador[] {
  const tramos = tramosEnCampo(partido, eventos);
  const nombres = new Map(partido.convocatoria.map((c) => [c.dorsal, c.nombre]));
  return [...tramos.entries()]
    .map(([dorsal, ts]) => {
      const dentro = eventos.filter((e) =>
        ts.some((t) => t.parte === e.parte && e.t >= t.desde && e.t < t.hasta),
      );
      const c = contar(dentro);
      return {
        dorsal,
        nombre: nombres.get(dorsal) ?? "",
        segundos: ts.reduce((s, t) => s + (t.hasta - t.desde), 0),
        golesFavor: c.gol,
        golesContra: c.golRival,
        perdidas: c.perdida,
        recuperaciones: c.recuperacion,
        tirosFavor: c.gol + c.tiroPuerta + c.tiroFuera,
        tirosContra: c.golRival + c.parada + c.tiroRivalFuera,
      };
    })
    .sort((a, b) => b.segundos - a.segundos || a.dorsal - b.dorsal);
}

/** Dorsales en el campo justo antes del instante t de una parte (para el «Sale» de un cambio). */
export function enCampoEn(
  partido: Partido,
  eventos: readonly Evento[],
  parte: Parte,
  t: number,
): Set<number> {
  const previos = eventos.filter((e) => e.parte < parte || (e.parte === parte && e.t < t));
  const dentro = new Set<number>();
  const titulares = partido.convocatoria.filter((c) => c.titular).map((c) => c.dorsal);
  // Los titulares, con los cambios anteriores aplicados en orden.
  for (const d of titulares) dentro.add(d);
  for (const c of previos
    .filter((e) => e.tipo === "cambio")
    .sort((a, b) => a.parte - b.parte || a.t - b.t)) {
    if (c.dorsal !== undefined) dentro.delete(c.dorsal);
    if (c.entra !== undefined) dentro.add(c.entra);
  }
  return dentro;
}
