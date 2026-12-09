import { EVENTOS, type Evento, type Parte, type TipoEvento, type Zona } from "./partido";

/**
 * Buscador de jugadas que entiende frases libres en español («salidas de balón con conducción en
 * campo rival», «pérdidas que acaban en tiro», «envíos largos del 5 en la 2ª parte»). No es un
 * modelo de lenguaje: un vocabulario de fútbol amplio (sinónimos, plurales, verbos) y lo que se
 * pone tras «con»/«por» se busca en las etiquetas de las jugadas. Dice qué palabras no entendió.
 */
export interface FiltroJugadas {
  readonly tipos?: readonly TipoEvento[];
  readonly parte?: Parte;
  readonly zona?: Zona;
  readonly dorsal?: number;
  /** Recuperaciones antes de N s de que el rival tuviera el balón. */
  readonly rapidoS?: number;
  /** Palabras que deben aparecer en las etiquetas (se comparan por su raíz: «conducción» casa
   * con «central conduce»). */
  readonly etiquetas?: readonly string[];
  /** Minutos de la parte. */
  readonly minutos?:
    { readonly desde: number; readonly hasta: number } | { readonly ultimos: number };
  /** Solo las seguidas, en ≤ 20 s, de alguna jugada de estos tipos («que acaban en tiro»). */
  readonly seguidaDe?: readonly TipoEvento[];
}

export interface Entendido {
  readonly filtro: FiltroJugadas;
  /** Palabras que no se han entendido (para decírselo). */
  readonly sinEntender: readonly string[];
}

export const quitarTildes = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** Raíz de una palabra para comparar etiquetas: sin tildes, sin plural y como mucho 6 letras. */
export function raiz(palabra: string): string {
  const p = quitarTildes(palabra).replace(/[^a-zñ0-9]/g, "");
  const singular =
    p.length > 4 && p.endsWith("es")
      ? p.slice(0, -2)
      : p.length > 3 && p.endsWith("s")
        ? p.slice(0, -1)
        : p;
  return singular.slice(0, 6);
}

/** Etiquetas conocidas: distintas formas de decir lo mismo → la raíz que se busca. */
const SINONIMOS_ETIQUETA: ReadonlyArray<[RegExp, string]> = [
  [/\b(conduc\w*|conducir|llevando el balon)\b/, "conducción"],
  [/\b(pared(es)?|uno ?dos|1 ?- ?2|tuya ?mia)\b/, "paredes"],
  [/\b(bandas?|costados?|exterior|carril(es)? exterior(es)?)\b/, "banda"],
  [/\b(dentro|interior|carril central|por el centro)\b/, "dentro"],
  [/\b(presion\w*|presionando|apret\w*)\b/, "presión"],
  [/\b(centrales?)\b/, "central"],
  [/\b(laterales?|carrileros?)\b/, "lateral"],
  [/\b(pivotes?|mediocentros?)\b/, "pivote"],
  [/\b(regates?|regatea\w*|desborde\w*|1 ?contra ?1|uno contra uno)\b/, "regate"],
];

const VACIAS = new Set(
  (
    "tras haciendo mediante luego despues a al algo algun alguna algunas alguno algunos ante antes aqui asi cada como con contra cual " +
    "cuales cuando cuanta cuantas cuanto cuantos de del desde donde dos e el ella ellas ellos en " +
    "entre era eran es esa esas ese eso esos esta estas este esto estos fue fueron ha han has hay " +
    "hemos hicimos hizo hubo la las le les lo los mas me mi mis muy nos nuestra nuestras nuestro " +
    "nuestros o otra otras otro otros para pero por que quiero quiere se sea sean ser si sin sobre " +
    "solo son su sus tambien te todas todo todos tu tus un una unas uno unos vs y ya yo " +
    "guardame guarda guardar ensename ensena muestrame muestra dame da busca buscame buscar saca " +
    "sacame sacar ver veo pon ponme hazme haz clip clips jugada jugadas accion acciones partido " +
    "momento momentos vez veces video videos donde hayamos hayan haya tenido tuvimos hacemos " +
    "hace hacen hecho hechas hechos ellos nosotros equipo mi equipo nuestro equipo cuales todas"
  ).split(" "),
);

/** Tipos de jugada que aparecen en un trozo de frase. `lado` decide de quién son tiros y goles. */
function tiposEn(t: string, lado: "nosotros" | "rival"): { tipos: TipoEvento[]; resto: string } {
  let r = ` ${t} `;
  const tipos: TipoEvento[] = [];
  const quitar = (re: RegExp, ...ts: TipoEvento[]) => {
    if (!re.test(r)) return;
    tipos.push(...ts);
    r = r.replace(new RegExp(re.source, "g"), " ");
  };
  quitar(
    /\b(salid\w* (de |del )?(balon|pelota|juego)|salir (jugando|desde atras|con (el )?balon)|salidas?|inicio de juego|iniciar|construccion|construir|saques? de puerta)\b/,
    "salidaBalon",
  );
  // «Nos roban» es pérdida (antes que «robo»).
  quitar(
    /\b(perd\w*|nos (la |lo )?(roban|quitan|robaron|quitaron|han robado|han quitado)|balones? perdidos?|regalos?)\b/,
    "perdida",
  );
  quitar(
    /\b(recup\w*|rob(o|os|ar|amos|ada|adas|ado|ados|a|an|e)|quit(amos|ar|ada|adas|ado|ados)|ganar (el )?balon|balones? ganados?)\b/,
    "recuperacion",
  );
  quitar(
    /\b((balon(es)?|envios?|pases?|desplazamientos?) (en )?larg\w*|pelotaz\w*|en largo|juego directo|patadon\w*|balonazos?)\b/,
    lado === "rival" ? "balonLargoRival" : "balonLargo",
  );
  quitar(/\b(contraataques?|contras|transicion\w*|contragolpes?)\b/, "recuperacion");
  quitar(/\b(cambios?|sustitucion\w*)\b/, "cambio");
  quitar(/\b(goles?|golazos?|marcados?)\b/, lado === "rival" ? "golRival" : "gol");
  quitar(/\b(paradas?|paradon\w*)\b/, "parada");
  if (/\b(tiros?|disparos?|remates?|chuts?|chutes?|ocasion\w*|llegadas?)\b/.test(r)) {
    const aPuerta = /\ba puerta\b|\bentre palos\b/.test(r);
    const fuera = /\bfuera\b|\bdesviados?\b/.test(r);
    if (lado === "rival") {
      if (!fuera) tipos.push("golRival", "parada");
      if (!aPuerta) tipos.push("tiroRivalFuera");
    } else {
      if (!fuera) tipos.push("gol", "tiroPuerta");
      if (!aPuerta) tipos.push("tiroFuera");
    }
    r = r.replace(
      /\b(tiros?|disparos?|remates?|chuts?|chutes?|ocasion\w*|llegadas?|a puerta|entre palos|fuera|desviados?)\b/g,
      " ",
    );
  }
  quitar(
    /\b(corners?|saques? de esquina|balon parado|abp)\b/,
    lado === "rival" ? "cornerRival" : "corner",
  );
  return { tipos, resto: r };
}

export function entenderBusqueda(texto: string, ignorar: readonly string[] = []): Entendido {
  let t = ` ${quitarTildes(texto)
    .replace(/[¿?¡!.,;:()"«»]/g, " ")
    .replace(/\s+/g, " ")} `;
  for (const p of ignorar) {
    const x = quitarTildes(p).trim();
    if (x.length >= 3) t = t.split(x).join(" ");
  }
  const consumir = (re: RegExp) => {
    t = t.replace(new RegExp(re.source, "g"), " ");
  };
  const rival =
    /\b(en contra|del rival|rival(es)?|encajad[oa]s?|encajamos|nos (han )?(marcado|metido)|suyos?|suyas?|de ellos|ellos)\b/.test(
      t,
    ) && !/\b(campo|mitad|area) (del )?(rival|contrario|de ellos)\b|\bsu campo\b/.test(t);

  // «Que acaban en tiro»: lo de después del conector son las jugadas que siguen.
  let seguidaDe: TipoEvento[] = [];
  const conector =
    /\b(que (acaban|acabaron|terminan|terminaron|acaba|termina) (en|con)|seguid[oa]s? de|y (luego|despues)|que (dan|dieron|provocan|provocaron) (un |una )?)\b/.exec(
      t,
    );
  if (conector) {
    const despues = t.slice(conector.index + conector[0].length);
    t = t.slice(0, conector.index);
    const ladoAntes = /\bperd|nos (la |lo )?(roban|quitan)/.test(t) ? "rival" : "nosotros";
    const r = tiposEn(despues, ladoAntes);
    seguidaDe = r.tipos;
    t = `${t} ${r.resto}`;
  }

  const zona: Zona | undefined =
    /\b(campo propio|nuestro campo|campo nuestro|propio campo|nuestra mitad|mitad propia|zona baja|nuestra area|area propia|atras|en defensa|cerca de nuestra porteria)\b/.test(
      t,
    )
      ? "propio"
      : /\b(campo (del )?rival|campo contrario|su campo|campo de ellos|su mitad|mitad (del )?rival|mitad contraria|zona alta|ultimo tercio|area (del )?rival|area contraria|arriba|en ataque)\b/.test(
            t,
          )
        ? "rival"
        : undefined;
  consumir(
    /\b(campo propio|nuestro campo|campo nuestro|propio campo|nuestra mitad|mitad propia|zona baja|nuestra area|area propia|atras|en defensa|cerca de nuestra porteria|campo (del )?rival|campo contrario|su campo|campo de ellos|su mitad|mitad (del )?rival|mitad contraria|zona alta|ultimo tercio|area (del )?rival|area contraria|arriba|en ataque)\b/,
  );

  const rapido = /\bantes de (\d{1,2}) ?(s|seg|segundos?)\b/.exec(t);
  const rapidoS = rapido && /\b(rob|recup|quit)/.test(t) ? Number(rapido[1]) : undefined;
  consumir(/\bantes de \d{1,2} ?(s|seg|segundos?)\b/);

  const parte: Parte | undefined = /\b(1a|1ª|primera|1|1º|primer) ?(parte|tiempo)\b/.test(t)
    ? 1
    : /\b(2a|2ª|segunda|2|2º|segundo) ?(parte|tiempo)\b/.test(t)
      ? 2
      : undefined;
  consumir(/\b(1a|1ª|primera|1|1º|primer|2a|2ª|segunda|2|2º|segundo) ?(parte|tiempo)\b/);

  let minutos: FiltroJugadas["minutos"];
  const entre =
    /\b(entre|del|desde el) (el )?(minuto |min )?(\d{1,2}) (y|al|hasta el) (el )?(minuto |min )?(\d{1,2})\b/.exec(
      t,
    );
  const primeros = /\bprimeros (\d{1,2}) (minutos|min)\b/.exec(t);
  const ultimos = /\bultimos (\d{1,2}) (minutos|min)\b/.exec(t);
  const desdeMin = /\ba partir del (minuto )?(\d{1,2})\b/.exec(t);
  const hastaMin = /\bantes del (minuto )?(\d{1,2})\b/.exec(t);
  if (entre) {
    const x = Number(entre[4]);
    const y = Number(entre[8]);
    minutos = { desde: Math.min(x, y), hasta: Math.max(x, y) };
  } else if (primeros) minutos = { desde: 0, hasta: Number(primeros[1]) };
  else if (ultimos) minutos = { ultimos: Number(ultimos[1]) };
  else if (desdeMin) minutos = { desde: Number(desdeMin[2]), hasta: 999 };
  else if (hastaMin) minutos = { desde: 0, hasta: Number(hastaMin[2]) };
  consumir(
    /\b(entre|del|desde el) (el )?(minuto |min )?\d{1,2} (y|al|hasta el) (el )?(minuto |min )?\d{1,2}\b|\b(primeros|ultimos) \d{1,2} (minutos|min)\b|\ba partir del (minuto )?\d{1,2}\b|\bantes del (minuto )?\d{1,2}\b/,
  );

  const dorsalM = /\b(?:dorsal|del|el|#|numero|jugador|n)\s*#?(\d{1,2})\b/.exec(t);
  const dorsal = dorsalM?.[1] ? Number(dorsalM[1]) : undefined;
  if (dorsalM) consumir(/\b(?:dorsal|del|el|#|numero|jugador|n)\s*#?\d{1,2}\b/);

  const { tipos, resto } = tiposEn(t, rival ? "rival" : "nosotros");
  t = resto;
  if (rapidoS !== undefined && !tipos.includes("recuperacion")) tipos.push("recuperacion");
  // Contraataque = recuperación que acaba en tiro nuestro.
  if (
    /\b(contraataques?|contras|transicion\w*|contragolpes?)\b/.test(quitarTildes(texto)) &&
    !seguidaDe.length
  ) {
    seguidaDe = ["gol", "tiroPuerta", "tiroFuera"];
  }
  consumir(
    /\b(en contra|del rival|rival(es)?|encajad[oa]s?|encajamos|nos (han )?(marcado|metido)|suyos?|suyas?|de ellos|ellos)\b/,
  );

  // Etiquetas: sinónimos conocidos y, si hay «con/por», el resto de palabras.
  const etiquetas: string[] = [];
  for (const [re, r] of SINONIMOS_ETIQUETA) {
    if (re.test(t)) {
      etiquetas.push(r);
      consumir(re);
    }
  }
  const palabras = t.split(" ").filter((w) => w && !VACIAS.has(w) && !/^\d+$/.test(w));
  const conConector = /\b(con|por|haciendo|mediante|tras)\b/.test(t);
  const sinEntender: string[] = [];
  for (const w of palabras) {
    if (conConector && w.length >= 3) etiquetas.push(w);
    else sinEntender.push(w);
  }

  const filtro: FiltroJugadas = {
    ...(tipos.length ? { tipos: [...new Set(tipos)] } : {}),
    ...(parte ? { parte } : {}),
    ...(zona ? { zona } : {}),
    ...(dorsal !== undefined ? { dorsal } : {}),
    ...(rapidoS !== undefined ? { rapidoS } : {}),
    ...(etiquetas.length ? { etiquetas: [...new Set(etiquetas)] } : {}),
    ...(minutos ? { minutos } : {}),
    ...(seguidaDe.length ? { seguidaDe: [...new Set(seguidaDe)] } : {}),
  };
  return { filtro, sinEntender };
}

export function interpretarBusqueda(texto: string): FiltroJugadas {
  return entenderBusqueda(texto).filtro;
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

/** ¿Tiene la jugada todas esas raíces en sus etiquetas? («conduc» casa con «central conduce»). */
export function tieneEtiquetas(e: Evento, buscadas: readonly string[]): boolean {
  const palabras = (e.etiquetas ?? []).flatMap((x) => x.split(/\s+/)).map(raiz);
  return buscadas
    .map(raiz)
    .every((r) => palabras.some((p) => p.length >= 3 && (p.startsWith(r) || r.startsWith(p))));
}

export function filtrarJugadas(eventos: readonly Evento[], f: FiltroJugadas): Evento[] {
  // «Últimos N minutos»: la duración de cada parte se toma de la última jugada vista en ella.
  const finDe = new Map<string, number>();
  if (f.minutos && "ultimos" in f.minutos) {
    for (const e of eventos) {
      const k = `${e.partidoId}|${e.parte}`;
      finDe.set(k, Math.max(finDe.get(k) ?? 0, e.t));
    }
  }
  return eventos.filter((e) => {
    if (f.tipos && !f.tipos.includes(e.tipo)) return false;
    if (f.parte && e.parte !== f.parte) return false;
    if (f.zona && e.zona !== f.zona) return false;
    if (f.dorsal !== undefined && e.dorsal !== f.dorsal) return false;
    if (f.etiquetas && !tieneEtiquetas(e, f.etiquetas)) return false;
    if (f.minutos) {
      if ("ultimos" in f.minutos) {
        const fin = finDe.get(`${e.partidoId}|${e.parte}`) ?? 0;
        if (e.t < fin - f.minutos.ultimos * 60) return false;
      } else if (e.t < f.minutos.desde * 60 || e.t >= f.minutos.hasta * 60) return false;
    }
    if (f.rapidoS !== undefined) {
      const s = segundosDesdeSuPosesion(eventos, e);
      if (s === null || s > f.rapidoS) return false;
    }
    if (f.seguidaDe) {
      const sigue = eventos.some(
        (o) =>
          o.partidoId === e.partidoId &&
          o.parte === e.parte &&
          o.t > e.t &&
          o.t - e.t <= 20 &&
          f.seguidaDe!.includes(o.tipo),
      );
      if (!sigue) return false;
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
    !f.etiquetas &&
    !f.minutos &&
    !f.seguidaDe
  );
}

/** Nombre de lo que se busca: «pérdidas», «tiros», «tiros en contra»… */
export function nombreDe(tipos: readonly TipoEvento[] | undefined): string {
  if (!tipos || tipos.length === 0) return "jugadas";
  const s = new Set(tipos);
  const es = (...xs: TipoEvento[]) => xs.length === s.size && xs.every((x) => s.has(x));
  if (es("gol", "tiroPuerta", "tiroFuera")) return "tiros";
  if (es("gol", "tiroPuerta")) return "tiros a puerta";
  if (es("golRival", "parada", "tiroRivalFuera")) return "tiros en contra";
  if (es("golRival", "parada")) return "tiros en contra a puerta";
  if (tipos.length === 1) return EVENTOS[tipos[0]!].plural;
  return tipos.map((t) => EVENTOS[t].plural).join(" y ");
}

/** Nombre corto de una búsqueda, para la carpeta de sus clips: «Salidas de balón con conducción · 1ª parte». */
export function nombreDeFiltro(f: FiltroJugadas): string {
  const base = f.rapidoS !== undefined ? `robos antes de ${f.rapidoS} s` : nombreDe(f.tipos);
  const extra: string[] = [];
  if (f.etiquetas) extra.push(`con ${f.etiquetas.join(" y ")}`);
  if (f.seguidaDe) extra.push(`que acaban en ${nombreDe(f.seguidaDe)}`);
  if (f.zona) extra.push(f.zona === "propio" ? "en campo propio" : "en campo rival");
  if (f.dorsal !== undefined) extra.push(`del #${f.dorsal}`);
  const minutos = f.minutos
    ? "ultimos" in f.minutos
      ? ` · últimos ${f.minutos.ultimos} min`
      : f.minutos.hasta >= 999
        ? ` · desde el minuto ${f.minutos.desde}`
        : ` · minutos ${f.minutos.desde}–${f.minutos.hasta}`
    : "";
  const texto = [base, ...extra].join(" ") + (f.parte ? ` · ${f.parte}ª parte` : "") + minutos;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
