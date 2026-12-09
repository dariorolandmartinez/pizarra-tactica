import { interpretarBusqueda, type FiltroJugadas } from "../partidos/buscar";
import type { TipoEvento } from "../partidos/partido";

/**
 * Analista de la app: entiende preguntas en español sobre los partidos etiquetados. No es un
 * modelo de lenguaje: reconoce la intención y los filtros, y el cálculo lo hace la app con los
 * datos reales (nunca se inventa un número).
 */
export type Intencion =
  | "ayuda"
  | "informe"
  | "fuertes"
  | "mejorar"
  | "patrones"
  | "evolucion"
  | "comparar"
  | "balonesLargos"
  | "posesion"
  | "recuperacion"
  | "ranking"
  | "cuando"
  | "jugadas"
  | "contar";

export type Minutos =
  { readonly desde: number; readonly hasta: number } | { readonly ultimos: number };

export interface Consulta {
  readonly intencion: Intencion;
  readonly filtro: FiltroJugadas;
  readonly minutos?: Minutos;
  /** «Goles tras córner»: solo las jugadas que llegan en los 20 s siguientes a un córner. */
  readonly trasCorner?: boolean;
}

export function normalizarPregunta(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[¿?¡!.,;:()"«»]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Tipos de jugada a partir de verbos («quién pierde más», «nos llegan»). */
function tiposPorVerbo(t: string): TipoEvento[] {
  const tipos: TipoEvento[] = [];
  if (/\b(pierde|pierden|perdemos|perdio|perder|pierdo)\b/.test(t)) tipos.push("perdida");
  if (/\b(recupera|recuperan|recuperamos|recupero|roba|roban|robamos|robo)\b/.test(t)) {
    tipos.push("recuperacion");
  }
  if (/\b(marca|marcan|marcamos|marco|goleador|anota|anotan)\b/.test(t)) tipos.push("gol");
  if (/\b(nos llegan|nos atacan|nos tiran|nos chutan|ocasiones en contra|nos rematan)\b/.test(t)) {
    tipos.push("golRival", "parada", "tiroRivalFuera");
  } else if (/\b(tira|tiran|tiramos|dispara|disparan|remata|rematan|chuta|chutan)\b/.test(t)) {
    tipos.push("gol", "tiroPuerta", "tiroFuera");
  }
  if (/\b(para|paro|paradas)\b/.test(t) && /\bportero\b/.test(t)) tipos.push("parada");
  return tipos;
}

function leerMinutos(t: string): Minutos | undefined {
  const entre =
    /entre (?:el )?(?:minuto |min )?(\d{1,2}) y (?:el )?(?:minuto |min )?(\d{1,2})/.exec(t);
  if (entre) {
    const a = Number(entre[1]);
    const b = Number(entre[2]);
    return { desde: Math.min(a, b), hasta: Math.max(a, b) };
  }
  const primeros = /primeros (\d{1,2}) (?:minutos|min)/.exec(t);
  if (primeros) return { desde: 0, hasta: Number(primeros[1]) };
  const ultimos = /ultimos (\d{1,2}) (?:minutos|min)/.exec(t);
  if (ultimos) return { ultimos: Number(ultimos[1]) };
  return undefined;
}

export function entenderPregunta(texto: string): Consulta {
  const t = normalizarPregunta(texto);
  // Los minutos los lleva la consulta (con la duración real de cada parte), no el filtro.
  const { minutos: _m, ...sinMinutos } = interpretarBusqueda(texto);
  void _m;
  let filtro: FiltroJugadas = sinMinutos;
  if (!filtro.tipos) {
    const verbos = tiposPorVerbo(t);
    if (verbos.length) filtro = { ...filtro, tipos: [...new Set(verbos)] };
  }
  const minutos = leerMinutos(t);
  const trasCorner =
    /\b(tras|despues de|de|a la salida de) (un |los )?corner/.test(t) && !!filtro.tipos;
  if (trasCorner && filtro.tipos) {
    const sinCorner = filtro.tipos.filter((x) => x !== "corner" && x !== "cornerRival");
    if (sinCorner.length) filtro = { ...filtro, tipos: sinCorner };
  }
  const con = (intencion: Intencion): Consulta => ({
    intencion,
    filtro,
    ...(minutos ? { minutos } : {}),
    ...(trasCorner ? { trasCorner } : {}),
  });

  if (!t || /\b(ayuda|que puedes|que sabes|como funcionas|que te puedo preguntar)\b/.test(t)) {
    return con("ayuda");
  }
  if (
    /\b(resumen|informe|analiza|analisis|valoracion|valora|como (hemos|ha|habeis) (jugado|ido))\b/.test(
      t,
    )
  ) {
    return con("informe");
  }
  if (/\b(mejorar|hacemos mal|fallamos|debilidad\w*|puntos debiles|errores|que falla)\b/.test(t)) {
    return con("mejorar");
  }
  if (/\b(hacemos bien|puntos fuertes|fortaleza\w*|lo mejor|que funciona)\b/.test(t)) {
    return con("fuertes");
  }
  if (
    /\b(patron\w*|se repite\w*|repetimos|repite|habito\w*|costumbre\w*|de donde vienen|origen de los goles|antes de los goles|como nos marcan|como marcamos|segun el marcador|ganando|perdiendo el partido|empatando)\b/.test(
      t,
    )
  ) {
    return con("patrones");
  }
  if (
    /\b(evolucion\w*|ultimos partidos|partido a partido|progres\w*|tendencia|mejorando|empeorando|temporada)\b/.test(
      t,
    )
  ) {
    return con("evolucion");
  }
  if (
    /\b(compara\w*|diferencia\w*|entre (las )?partes|1a y (la )?2a|primera y (la )?segunda)\b/.test(
      t,
    )
  ) {
    return con("comparar");
  }
  if (
    /\b(balon(es)? larg\w*|pelotazo\w*)\b/.test(t) &&
    /\b(ganad\w*|ganamos|perdid\w*|exito|acertad\w*|cuantos.*(y|de ellos))\b/.test(t)
  ) {
    return {
      intencion: "balonesLargos",
      filtro: { ...filtro, tipos: ["balonLargo"] },
      ...(minutos ? { minutos } : {}),
    };
  }
  if (/\bposesion\b/.test(t)) return con("posesion");
  if (
    /\b(tarda\w* en recuperar|recuperacion tras perdida|tras perder|tiempo (de|en) recuper\w*|reaccion tras perdida|despues de perder)\b/.test(
      t,
    )
  ) {
    return con("recuperacion");
  }
  if (
    /\b(quien|quienes|que jugador|que dorsal|cual|el que mas|jugador que mas|mas .*(jugador|dorsal))\b/.test(
      t,
    ) &&
    filtro.tipos
  ) {
    return con("ranking");
  }
  if (
    /\b(cuando|en que (tramo|minuto|momento|parte)|que tramo|que minuto|que momento)\b/.test(t) &&
    filtro.tipos
  ) {
    return con("cuando");
  }
  if (/\b(cuant\w*|numero de|total de|cantidad)\b/.test(t)) return con("contar");
  if (/\b(saca\w*|ensena\w*|muestra\w*|dame|ver|clips?|videos?|jugadas)\b/.test(t))
    return con("jugadas");
  return con(filtro.tipos ? "contar" : "ayuda");
}
