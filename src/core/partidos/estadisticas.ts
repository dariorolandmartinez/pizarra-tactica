import {
  EVENTOS,
  minuto,
  type Evento,
  type Lado,
  type Parte,
  type Partido,
  type TipoEvento,
  type Zona,
} from "./partido";

export type Conteo = Record<TipoEvento, number>;

export function conteoVacio(): Conteo {
  return Object.fromEntries(Object.keys(EVENTOS).map((k) => [k, 0])) as Conteo;
}

export function contar(eventos: readonly Evento[]): Conteo {
  const c = conteoVacio();
  for (const e of eventos) c[e.tipo] += 1;
  return c;
}

const deParte = (eventos: readonly Evento[], parte?: Parte) =>
  parte ? eventos.filter((e) => e.parte === parte) : [...eventos];

const ordenados = (eventos: readonly Evento[]) =>
  [...eventos].sort((a, b) => a.parte - b.parte || a.t - b.t);

export interface Resumen {
  readonly goles: { readonly nosotros: number; readonly rival: number };
  readonly tiros: {
    readonly nosotros: { readonly total: number; readonly aPuerta: number };
    readonly rival: { readonly total: number; readonly aPuerta: number };
  };
  readonly corners: { readonly nosotros: number; readonly rival: number };
  readonly perdidas: { readonly total: number; readonly propio: number; readonly rival: number };
  readonly recuperaciones: {
    readonly total: number;
    readonly propio: number;
    readonly rival: number;
  };
  readonly balonesLargos: { readonly nosotros: number; readonly rival: number };
  readonly paradas: number;
  /** % de posesión estimada (null si no hay datos para calcularla). */
  readonly posesion: number | null;
  /** Segundos de media entre una pérdida y la siguiente recuperación. */
  readonly recuperacionMedia: number | null;
}

function porZona(eventos: readonly Evento[], tipo: TipoEvento) {
  const de = eventos.filter((e) => e.tipo === tipo);
  return {
    total: de.length,
    propio: de.filter((e) => e.zona === "propio").length,
    rival: de.filter((e) => e.zona === "rival").length,
  };
}

/** Resumen de una parte (o del partido entero si no se indica). */
export function resumen(partido: Partido, eventos: readonly Evento[], parte?: Parte): Resumen {
  const ev = deParte(eventos, parte);
  const c = contar(ev);
  const partes: Parte[] = parte ? [parte] : [1, 2];
  let nuestra = 0;
  let total = 0;
  const tiempos: number[] = [];
  for (const p of partes) {
    const pos = posesion(eventos, p, duracionDe(partido, eventos, p));
    nuestra += pos.nosotros;
    total += pos.nosotros + pos.rival;
    tiempos.push(...tiemposDeRecuperacion(eventos, p));
  }
  return {
    goles: { nosotros: c.gol, rival: c.golRival },
    tiros: {
      nosotros: { total: c.gol + c.tiroPuerta + c.tiroFuera, aPuerta: c.gol + c.tiroPuerta },
      rival: { total: c.golRival + c.parada + c.tiroRivalFuera, aPuerta: c.golRival + c.parada },
    },
    corners: { nosotros: c.corner, rival: c.cornerRival },
    perdidas: porZona(ev, "perdida"),
    recuperaciones: porZona(ev, "recuperacion"),
    balonesLargos: { nosotros: c.balonLargo, rival: c.balonLargoRival },
    paradas: c.parada,
    posesion: total > 0 ? Math.round((nuestra / total) * 100) : null,
    recuperacionMedia: media(tiempos),
  };
}

export function marcador(eventos: readonly Evento[]): { nosotros: number; rival: number } {
  const c = contar(eventos);
  return { nosotros: c.gol, rival: c.golRival };
}

/** Duración conocida de la parte o, si no, hasta la última jugada etiquetada. */
export function duracionDe(partido: Partido, eventos: readonly Evento[], parte: Parte): number {
  const conocida = partido.duracionParte[parte - 1];
  if (conocida) return conocida;
  const ts = eventos.filter((e) => e.parte === parte).map((e) => e.t);
  return ts.length ? Math.max(...ts) : 0;
}

/**
 * Posesión estimada: cada jugada que cambia la posesión (pérdida, recuperación, «balón nuestro»,
 * «balón suyo», gol, tiro fuera…) marca quién tiene el balón hasta la siguiente. Antes de la
 * primera no se sabe y no cuenta.
 */
export function posesion(
  eventos: readonly Evento[],
  parte: Parte,
  duracion: number,
): { nosotros: number; rival: number } {
  const cambios = ordenados(deParte(eventos, parte)).filter(
    (e) => EVENTOS[e.tipo].posesionDespues !== null,
  );
  const acc = { nosotros: 0, rival: 0 };
  cambios.forEach((e, i) => {
    const fin = cambios[i + 1]?.t ?? Math.max(duracion, e.t);
    acc[EVENTOS[e.tipo].posesionDespues as Lado] += Math.max(0, fin - e.t);
  });
  return acc;
}

/** Segundos entre cada pérdida y la siguiente recuperación de la misma parte. */
export function tiemposDeRecuperacion(eventos: readonly Evento[], parte: Parte): number[] {
  const ev = ordenados(deParte(eventos, parte));
  const tiempos: number[] = [];
  let perdida: Evento | null = null;
  for (const e of ev) {
    if (e.tipo === "perdida") perdida = e;
    else if (e.tipo === "recuperacion" && perdida) {
      tiempos.push(e.t - perdida.t);
      perdida = null;
    } else if (EVENTOS[e.tipo].posesionDespues === "nosotros") {
      // El balón volvió por otra vía (gol en contra, saque…): esa pérdida no cuenta.
      perdida = null;
    }
  }
  return tiempos;
}

function media(xs: readonly number[]): number | null {
  return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;
}

export const TRAMO_S = 600;

export interface Tramo {
  readonly parte: Parte;
  readonly desde: number;
  readonly hasta: number;
  readonly conteo: Conteo;
}

/** Tramos de 10 minutos de cada parte con lo que pasó en cada uno. */
export function tramos(partido: Partido, eventos: readonly Evento[]): Tramo[] {
  const lista: Tramo[] = [];
  for (const parte of [1, 2] as const) {
    const dur = duracionDe(partido, eventos, parte);
    if (dur <= 0) continue;
    for (let desde = 0; desde < dur; desde += TRAMO_S) {
      const hasta = Math.min(dur, desde + TRAMO_S);
      const ultimo = hasta >= dur;
      const dentro = eventos.filter(
        (e) => e.parte === parte && e.t >= desde && (ultimo ? e.t <= hasta : e.t < hasta),
      );
      lista.push({ parte, desde, hasta, conteo: contar(dentro) });
    }
  }
  return lista;
}

const nombreParte = (p: Parte) => (p === 1 ? "1ª parte" : "2ª parte");

function veces(f: number): string {
  if (f < 2.5) return "el doble";
  if (f < 3.5) return "el triple";
  return `${Math.round(f)} veces más`;
}

/**
 * Avisos automáticos: tramos de 10 minutos con muchas más pérdidas, tiros en contra o córners en
 * contra que el resto del partido, y cambios grandes entre la 1ª y la 2ª parte.
 */
export function alertas(partido: Partido, eventos: readonly Evento[]): string[] {
  const avisos: string[] = [];
  const ts = tramos(partido, eventos);
  const enContra = (c: Conteo) => c.golRival + c.parada + c.tiroRivalFuera;

  if (ts.length >= 2) {
    const reglas: { nombre: string; valor: (c: Conteo) => number }[] = [
      { nombre: "pérdidas", valor: (c) => c.perdida },
      { nombre: "tiros en contra", valor: enContra },
      { nombre: "córners en contra", valor: (c) => c.cornerRival },
    ];
    for (const regla of reglas) {
      ts.forEach((tramo, i) => {
        const v = regla.valor(tramo.conteo);
        const otros = ts.filter((_, j) => j !== i).map((x) => regla.valor(x.conteo));
        const mediaOtros = otros.reduce((a, b) => a + b, 0) / otros.length;
        const factor = v / Math.max(mediaOtros, 0.5);
        if (v >= 3 && factor >= 2) {
          avisos.push(
            `Entre el min ${Math.round(tramo.desde / 60)} y el ${Math.round(tramo.hasta / 60)} de la ${nombreParte(tramo.parte)} hubo ${veces(factor)} de ${regla.nombre} que en el resto del partido (${v}).`,
          );
        }
      });
    }
  }

  // 1ª frente a 2ª parte (solo si las dos tienen jugadas).
  if (!eventos.some((e) => e.parte === 1) || !eventos.some((e) => e.parte === 2)) return avisos;
  const r1 = resumen(partido, eventos, 1);
  const r2 = resumen(partido, eventos, 2);
  const t1 = tiemposDeRecuperacion(eventos, 1);
  const t2 = tiemposDeRecuperacion(eventos, 2);
  if (t1.length >= 2 && t2.length >= 2 && r1.recuperacionMedia && r2.recuperacionMedia) {
    const [a, b] = [r1.recuperacionMedia, r2.recuperacionMedia];
    if (Math.abs(a - b) >= 2 && Math.max(a, b) / Math.min(a, b) >= 1.5) {
      avisos.push(
        `En la 1ª parte recuperabais el balón en ${fmt(a)} s de media tras perder y en la 2ª en ${fmt(b)} s.`,
      );
    }
  }
  const comparar = (nombre: string, a: number, b: number) => {
    if (Math.max(a, b) >= 3 && Math.max(a, b) >= 2 * Math.max(1, Math.min(a, b))) {
      avisos.push(`${nombre}: ${a} en la 1ª parte y ${b} en la 2ª.`);
    }
  };
  comparar("Pérdidas en campo propio", r1.perdidas.propio, r2.perdidas.propio);
  comparar("Recuperaciones en campo rival", r1.recuperaciones.rival, r2.recuperaciones.rival);
  comparar("Tiros en contra", r1.tiros.rival.total, r2.tiros.rival.total);
  if (r1.posesion !== null && r2.posesion !== null && Math.abs(r1.posesion - r2.posesion) >= 15) {
    avisos.push(
      `La posesión estimada pasó del ${r1.posesion} % en la 1ª parte al ${r2.posesion} % en la 2ª.`,
    );
  }
  return avisos;
}

const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

export interface FilaJugador {
  readonly dorsal: number;
  readonly conteo: Conteo;
  readonly perdidas: { readonly propio: number; readonly rival: number };
  readonly recuperaciones: { readonly propio: number; readonly rival: number };
}

/** Lo que ha hecho cada dorsal (jugadas con dorsal asignado). */
export function porDorsal(eventos: readonly Evento[]): FilaJugador[] {
  const grupos = new Map<number, Evento[]>();
  for (const e of eventos) {
    if (e.dorsal === undefined) continue;
    grupos.set(e.dorsal, [...(grupos.get(e.dorsal) ?? []), e]);
  }
  const zona = (ev: Evento[], tipo: TipoEvento, z: Zona) =>
    ev.filter((e) => e.tipo === tipo && e.zona === z).length;
  return [...grupos.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([dorsal, ev]) => ({
      dorsal,
      conteo: contar(ev),
      perdidas: { propio: zona(ev, "perdida", "propio"), rival: zona(ev, "perdida", "rival") },
      recuperaciones: {
        propio: zona(ev, "recuperacion", "propio"),
        rival: zona(ev, "recuperacion", "rival"),
      },
    }));
}

/** «1ª 12:05 · Pérdida · campo propio · #7». */
export function describirEvento(e: Evento): string {
  const partes = [`${e.parte}ª ${minuto(e.t)}`, EVENTOS[e.tipo].nombre];
  if (e.tipo === "cambio") {
    if (e.dorsal !== undefined) partes.push(`sale el ${e.dorsal}`);
    if (e.entra !== undefined) partes.push(`entra el ${e.entra}`);
    return partes.join(" · ");
  }
  if (e.zona) partes.push(e.zona === "propio" ? "campo propio" : "campo rival");
  if (e.dorsal !== undefined) partes.push(`#${e.dorsal}`);
  return partes.join(" · ");
}
