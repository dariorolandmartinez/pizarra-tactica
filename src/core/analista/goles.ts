import type { Evento, TipoEvento } from "../partidos/partido";
import type { Patron } from "./patrones";

/**
 * Los goles en el análisis: de dónde vienen (qué pasó en los 30 s anteriores) y cómo juega el
 * equipo según el marcador (ganando, empatando, perdiendo).
 */

const ANTES_S = 30;

function previasDe(eventos: readonly Evento[], gol: Evento, tipos: readonly TipoEvento[]) {
  return eventos.filter(
    (e) =>
      e.partidoId === gol.partidoId &&
      e.parte === gol.parte &&
      tipos.includes(e.tipo) &&
      e.t < gol.t &&
      gol.t - e.t <= ANTES_S,
  );
}

export function patronesDeGoles(eventos: readonly Evento[]): Patron[] {
  const patrones: Patron[] = [];
  const enContra = eventos.filter((e) => e.tipo === "golRival");
  if (enContra.length > 0) {
    const trasPerdida = enContra.filter((g) => previasDe(eventos, g, ["perdida"]).length > 0);
    const perdidas = trasPerdida.flatMap((g) => previasDe(eventos, g, ["perdida"]).slice(-1));
    const enPropio = perdidas.filter((e) => e.zona === "propio").length;
    const trasCorner = enContra.filter((g) => previasDe(eventos, g, ["cornerRival"]).length > 0);
    const trasLargo = enContra.filter((g) => previasDe(eventos, g, ["balonLargoRival"]).length > 0);
    const partes = [
      trasPerdida.length
        ? `${trasPerdida.length} tras una pérdida nuestra${enPropio ? ` (${enPropio} en campo propio)` : ""}`
        : "",
      trasCorner.length ? `${trasCorner.length} tras córner` : "",
      trasLargo.length ? `${trasLargo.length} tras un balón largo suyo` : "",
    ].filter(Boolean);
    patrones.push({
      id: "goles-en-contra",
      titulo: "De dónde vienen los goles en contra",
      descripcion: partes.length
        ? `De ${enContra.length} goles en contra, ${partes.join(", ")} (en los 30 s anteriores).`
        : `${enContra.length} goles en contra sin una pérdida, córner o balón largo marcados en los 30 s anteriores.`,
      tono: "mal",
      jugadas: [...perdidas, ...enContra],
    });
  }
  const aFavor = eventos.filter((e) => e.tipo === "gol");
  if (aFavor.length > 0) {
    const trasRobo = aFavor.filter((g) => previasDe(eventos, g, ["recuperacion"]).length > 0);
    const robos = trasRobo.flatMap((g) => previasDe(eventos, g, ["recuperacion"]).slice(-1));
    const arriba = robos.filter((e) => e.zona === "rival").length;
    const trasCorner = aFavor.filter((g) => previasDe(eventos, g, ["corner"]).length > 0);
    const trasSalida = aFavor.filter((g) => previasDe(eventos, g, ["salidaBalon"]).length > 0);
    const partes = [
      trasRobo.length
        ? `${trasRobo.length} tras recuperar${arriba ? ` (${arriba} robando en campo rival)` : ""}`
        : "",
      trasCorner.length ? `${trasCorner.length} tras córner` : "",
      trasSalida.length ? `${trasSalida.length} desde una salida de balón` : "",
    ].filter(Boolean);
    if (partes.length) {
      patrones.push({
        id: "goles-a-favor",
        titulo: "De dónde vienen nuestros goles",
        descripcion: `De ${aFavor.length} goles a favor, ${partes.join(", ")} (en los 30 s anteriores).`,
        tono: "bien",
        jugadas: [...robos, ...aFavor],
      });
    }
  }
  const marcador = segunMarcador(eventos);
  if (marcador) patrones.push(marcador);
  return patrones;
}

type Estado = "ganando" | "empatando" | "perdiendo";

/** Minutos, pérdidas y tiros en cada estado del marcador. */
export function porMarcador(
  eventos: readonly Evento[],
): Record<Estado, { segundos: number; perdidas: number; tiros: number; tirosContra: number }> {
  const r: Record<
    Estado,
    { segundos: number; perdidas: number; tiros: number; tirosContra: number }
  > = {
    ganando: { segundos: 0, perdidas: 0, tiros: 0, tirosContra: 0 },
    empatando: { segundos: 0, perdidas: 0, tiros: 0, tirosContra: 0 },
    perdiendo: { segundos: 0, perdidas: 0, tiros: 0, tirosContra: 0 },
  };
  const partidos = [...new Set(eventos.map((e) => e.partidoId))];
  for (const id of partidos) {
    let nos = 0;
    let ellos = 0;
    for (const parte of [1, 2] as const) {
      const lista = eventos
        .filter((e) => e.partidoId === id && e.parte === parte)
        .sort((a, b) => a.t - b.t);
      if (!lista.length) continue;
      let desde = 0;
      const estado = (): Estado =>
        nos > ellos ? "ganando" : nos < ellos ? "perdiendo" : "empatando";
      for (const e of lista) {
        const s = estado();
        if (e.tipo === "perdida") r[s].perdidas++;
        if (e.tipo === "gol" || e.tipo === "tiroPuerta" || e.tipo === "tiroFuera") r[s].tiros++;
        if (e.tipo === "golRival" || e.tipo === "parada" || e.tipo === "tiroRivalFuera") {
          r[s].tirosContra++;
        }
        if (e.tipo === "gol" || e.tipo === "golRival") {
          r[s].segundos += e.t - desde;
          desde = e.t;
          if (e.tipo === "gol") nos++;
          else ellos++;
        }
      }
      r[estado()].segundos += Math.max(0, lista[lista.length - 1]!.t - desde);
    }
  }
  return r;
}

function segunMarcador(eventos: readonly Evento[]): Patron | null {
  const r = porMarcador(eventos);
  const estados = (Object.keys(r) as Estado[]).filter((s) => r[s].segundos >= 300);
  if (estados.length < 2) return null;
  const cada10 = (n: number, s: number) =>
    String(Math.round((n / s) * 600 * 10) / 10).replace(".", ",");
  const frases = estados.map(
    (s) =>
      `${s}: ${Math.round(r[s].segundos / 60)} min, ${cada10(r[s].perdidas, r[s].segundos)} pérdidas y ${cada10(r[s].tiros, r[s].segundos)} tiros cada 10 min`,
  );
  return {
    id: "segun-marcador",
    titulo: "Cómo jugamos según el marcador",
    descripcion: `${frases.join("; ")}.`,
    tono: "info",
    jugadas: [],
  };
}
