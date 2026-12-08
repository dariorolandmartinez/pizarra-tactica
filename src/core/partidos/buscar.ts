import { EVENTOS, type Evento, type Parte, type TipoEvento, type Zona } from "./partido";

/**
 * Buscador de jugadas con frases sencillas («pérdidas en campo propio de la 2ª parte», «goles del
 * 9», «córners en contra»). Sin IA: palabras clave.
 */
export interface FiltroJugadas {
  readonly tipos?: readonly TipoEvento[];
  readonly parte?: Parte;
  readonly zona?: Zona;
  readonly dorsal?: number;
  /** Recuperaciones antes de N s de que el rival tuviera el balón. */
  readonly rapidoS?: number;
  /** Solo jugadas con esta etiqueta («conducción»…). */
  readonly etiqueta?: string;
}

const quitarTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function interpretarBusqueda(texto: string): FiltroJugadas {
  const t = quitarTildes(texto);
  const rival =
    /\b(en contra|del rival|rival|rivales|encajad[oa]s?|encajamos|nos (?:han )?(?:marcado|metido)|suyos?|ellos)\b/.test(
      t,
    );
  const tipos: TipoEvento[] = [];
  if (/\bsalidas? (de|del) balon\b|\bsalidas\b/.test(t)) tipos.push("salidaBalon");
  if (/\bperdid/.test(t)) tipos.push("perdida");
  if (/\b(recuperac|robos?\b|robad)/.test(t)) tipos.push("recuperacion");
  if (/\bgol/.test(t)) tipos.push(rival ? "golRival" : "gol");
  if (/\bparadas?\b/.test(t)) tipos.push("parada");
  if (/\btiros?\b|\bdisparos?\b|\bremates?\b/.test(t)) {
    if (rival) {
      if (!/\bfuera\b/.test(t)) tipos.push("golRival", "parada");
      if (!/\ba puerta\b/.test(t)) tipos.push("tiroRivalFuera");
    } else {
      if (!/\bfuera\b/.test(t)) tipos.push("gol", "tiroPuerta");
      if (!/\ba puerta\b/.test(t)) tipos.push("tiroFuera");
    }
  }
  if (/\bcorner/.test(t)) tipos.push(rival ? "cornerRival" : "corner");
  if (/\b(balon(es)? larg|pelotazo|envios? larg)/.test(t)) {
    tipos.push(rival ? "balonLargoRival" : "balonLargo");
  }
  const parte: Parte | undefined = /\b(1a|1ª|primera|1)\s*parte\b|\bprimer tiempo\b/.test(t)
    ? 1
    : /\b(2a|2ª|segunda|2)\s*parte\b|\bsegundo tiempo\b/.test(t)
      ? 2
      : undefined;
  const zona: Zona | undefined =
    /\b(campo propio|nuestro campo|campo nuestro|propio campo|atras)\b/.test(t)
      ? "propio"
      : /\b(campo rival|campo contrario|su campo|campo de ellos|arriba)\b/.test(t)
        ? "rival"
        : undefined;
  const rapido = /\bantes de (\d{1,2}) ?(s|seg|segundos)\b/.exec(t);
  const rapidoS = rapido && /\b(rob|recuper)/.test(t) ? Number(rapido[1]) : undefined;
  if (rapidoS !== undefined && !tipos.includes("recuperacion")) tipos.push("recuperacion");
  const etiqueta = /\bconduc/.test(t) ? "conducción" : undefined;
  const sinTiempos = t.replace(/\bantes de \d{1,2} ?(s|seg|segundos)\b/g, " ");
  const m = /(?:dorsal|del|el|#|numero)\s*#?(\d{1,2})\b/.exec(sinTiempos);
  const dorsal = m?.[1] ? Number(m[1]) : undefined;
  return {
    ...(tipos.length ? { tipos: [...new Set(tipos)] } : {}),
    ...(parte ? { parte } : {}),
    ...(zona ? { zona } : {}),
    ...(dorsal !== undefined ? { dorsal } : {}),
    ...(rapidoS !== undefined ? { rapidoS } : {}),
    ...(etiqueta ? { etiqueta } : {}),
  };
}

/** Segundos desde que el rival tuvo el balón (última jugada que se lo dio) hasta `e`. */
export function segundosDesdeSuPosesion(eventos: readonly Evento[], e: Evento): number | null {
  let t: number | null = null;
  for (const o of eventos) {
    if (o.partidoId !== e.partidoId || o.parte !== e.parte || o.t > e.t || o.id === e.id) continue;
    if (EVENTOS[o.tipo].posesionDespues === "rival" && (t === null || o.t > t)) t = o.t;
  }
  return t === null ? null : e.t - t;
}

export function filtrarJugadas(eventos: readonly Evento[], f: FiltroJugadas): Evento[] {
  return eventos.filter((e) => {
    if (f.tipos && !f.tipos.includes(e.tipo)) return false;
    if (f.parte && e.parte !== f.parte) return false;
    if (f.zona && e.zona !== f.zona) return false;
    if (f.dorsal !== undefined && e.dorsal !== f.dorsal) return false;
    if (f.etiqueta && !(e.etiquetas ?? []).some((x) => x.toLowerCase().includes(f.etiqueta!))) {
      return false;
    }
    if (f.rapidoS !== undefined) {
      const s = segundosDesdeSuPosesion(eventos, e);
      if (s === null || s > f.rapidoS) return false;
    }
    return true;
  });
}

export function filtroVacio(f: FiltroJugadas): boolean {
  return (
    !f.tipos &&
    !f.parte &&
    !f.zona &&
    f.dorsal === undefined &&
    f.rapidoS === undefined &&
    !f.etiqueta
  );
}
