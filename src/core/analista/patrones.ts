import { alertas } from "../partidos/estadisticas";
import type { Evento, Partido, TipoEvento } from "../partidos/partido";

/** Algo que se repite en las jugadas etiquetadas, con las jugadas que lo prueban. */
export interface Patron {
  readonly id: string;
  readonly titulo: string;
  readonly descripcion: string;
  readonly tono: "bien" | "mal" | "info";
  readonly jugadas: readonly Evento[];
}

import { patronesDeGoles } from "./goles";

const TIROS_RIVAL: readonly TipoEvento[] = ["golRival", "parada", "tiroRivalFuera"];
const TIROS: readonly TipoEvento[] = ["gol", "tiroPuerta", "tiroFuera"];

const ordenar = (ev: readonly Evento[]) =>
  [...ev].sort((a, b) => a.partidoId.localeCompare(b.partidoId) || a.parte - b.parte || a.t - b.t);

/** Jugadas de tipo `origen` seguidas, en menos de `segundos`, de una de tipo `destino`. */
export function seguidasDe(
  eventos: readonly Evento[],
  origen: readonly TipoEvento[],
  destino: readonly TipoEvento[],
  segundos: number,
): Evento[] {
  const ev = ordenar(eventos);
  const res: Evento[] = [];
  ev.forEach((e, i) => {
    if (!origen.includes(e.tipo)) return;
    for (let j = i + 1; j < ev.length; j++) {
      const f = ev[j]!;
      if (f.partidoId !== e.partidoId || f.parte !== e.parte || f.t - e.t > segundos) break;
      if (destino.includes(f.tipo)) {
        res.push(e);
        break;
      }
    }
  });
  return res;
}

/** Jugadas de tipo `destino` que llegan menos de `segundos` después de una de tipo `origen`. */
export function precedidasDe(
  eventos: readonly Evento[],
  destino: readonly TipoEvento[],
  origen: readonly TipoEvento[],
  segundos: number,
): Evento[] {
  return eventos.filter(
    (e) =>
      destino.includes(e.tipo) &&
      eventos.some(
        (o) =>
          origen.includes(o.tipo) &&
          o.partidoId === e.partidoId &&
          o.parte === e.parte &&
          o.t <= e.t &&
          e.t - o.t <= segundos,
      ),
  );
}

/**
 * Balones largos ganados o perdidos (estimado): se cuenta como perdido si la siguiente jugada,
 * en menos de 6 s, es una pérdida nuestra o un «balón suyo».
 */
export function balonesLargos(eventos: readonly Evento[]): {
  enviados: number;
  perdidos: Evento[];
  ganados: number;
} {
  const enviados = eventos.filter((e) => e.tipo === "balonLargo");
  const perdidos = seguidasDe(eventos, ["balonLargo"], ["perdida", "posesionRival"], 6);
  return { enviados: enviados.length, perdidos, ganados: enviados.length - perdidos.length };
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

/** Busca lo que se repite. Con `partido` añade los avisos de tramos y partes de ese partido. */
export function buscarPatrones(eventos: readonly Evento[], partido?: Partido): Patron[] {
  const patrones: Patron[] = [];
  const perdidas = eventos.filter((e) => e.tipo === "perdida");
  const recuperaciones = eventos.filter((e) => e.tipo === "recuperacion");

  const peligrosas = seguidasDe(eventos, ["perdida"], [...TIROS_RIVAL, "cornerRival"], 20);
  if (peligrosas.length >= 2) {
    const propio = peligrosas.filter((e) => e.zona === "propio").length;
    patrones.push({
      id: "perdidas-peligrosas",
      titulo: "Pérdidas que acaban en ocasión del rival",
      descripcion: `${peligrosas.length} de ${perdidas.length} pérdidas terminaron en tiro o córner del rival en menos de 20 s${
        propio ? ` (${propio} de ellas en campo propio)` : ""
      }.`,
      tono: "mal",
      jugadas: peligrosas,
    });
  }

  patrones.push(...patronesDeGoles(eventos));

  const robosConTiro = seguidasDe(eventos, ["recuperacion"], TIROS, 20);
  if (robosConTiro.length >= 2) {
    const arriba = robosConTiro.filter((e) => e.zona === "rival").length;
    patrones.push({
      id: "robos-con-tiro",
      titulo: "Recuperaciones que acaban en tiro",
      descripcion: `${robosConTiro.length} recuperaciones terminaron en tiro nuestro en menos de 20 s${
        arriba >= robosConTiro.length / 2 ? ", sobre todo tras robar en campo rival" : ""
      }.`,
      tono: "bien",
      jugadas: robosConTiro,
    });
  }

  // Hábitos de jugadores.
  const porDorsal = (lista: readonly Evento[]) => {
    const m = new Map<number, Evento[]>();
    for (const e of lista)
      if (e.dorsal !== undefined) m.set(e.dorsal, [...(m.get(e.dorsal) ?? []), e]);
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  };
  const conDorsal = perdidas.filter((e) => e.dorsal !== undefined);
  const [masPierde] = porDorsal(perdidas);
  if (masPierde && masPierde[1].length >= 3 && masPierde[1].length / conDorsal.length >= 0.35) {
    const enPropio = masPierde[1].filter((e) => e.zona === "propio").length;
    patrones.push({
      id: "jugador-pierde",
      titulo: `El #${masPierde[0]} concentra las pérdidas`,
      descripcion: `${masPierde[1].length} de las ${conDorsal.length} pérdidas con dorsal${
        enPropio ? `, ${enPropio} en campo propio` : ""
      }.`,
      tono: "mal",
      jugadas: masPierde[1],
    });
  }
  const [masRecupera] = porDorsal(recuperaciones);
  if (masRecupera && masRecupera[1].length >= 3) {
    patrones.push({
      id: "jugador-recupera",
      titulo: `El #${masRecupera[0]} es quien más recupera`,
      descripcion: `${masRecupera[1].length} recuperaciones.`,
      tono: "bien",
      jugadas: masRecupera[1],
    });
  }

  // Al empezar las partes.
  const alEmpezar = eventos.filter((e) => TIROS_RIVAL.includes(e.tipo) && e.t < 300);
  if (alEmpezar.length >= 2) {
    patrones.push({
      id: "inicio-partes",
      titulo: "Os llegan al empezar las partes",
      descripcion: `${alEmpezar.length} tiros del rival en los primeros 5 minutos de una parte.`,
      tono: "mal",
      jugadas: alEmpezar,
    });
  }

  const bl = balonesLargos(eventos);
  if (bl.enviados >= 4) {
    const p = pct(bl.perdidos.length, bl.enviados);
    if (p >= 60) {
      patrones.push({
        id: "balones-largos",
        titulo: "Los balones largos se pierden casi siempre",
        descripcion: `${bl.perdidos.length} de ${bl.enviados} balones largos acabaron en pérdida enseguida (${p} %).`,
        tono: "mal",
        jugadas: bl.perdidos,
      });
    } else if (p <= 30) {
      patrones.push({
        id: "balones-largos",
        titulo: "Los balones largos os funcionan",
        descripcion: `Solo ${bl.perdidos.length} de ${bl.enviados} acabaron en pérdida enseguida.`,
        tono: "bien",
        jugadas: eventos.filter((e) => e.tipo === "balonLargo"),
      });
    }
  }

  const corners = seguidasDe(eventos, ["cornerRival"], TIROS_RIVAL, 15);
  if (corners.length >= 2) {
    patrones.push({
      id: "corners-contra",
      titulo: "Los córners en contra acaban en remate",
      descripcion: `${corners.length} córners en contra terminaron en tiro del rival.`,
      tono: "mal",
      jugadas: corners,
    });
  }

  if (partido) {
    alertas(partido, eventos).forEach((texto, i) =>
      patrones.push({
        id: `aviso-${i}`,
        titulo: "Aviso",
        descripcion: texto,
        tono: "info",
        jugadas: [],
      }),
    );
  }
  return patrones;
}
