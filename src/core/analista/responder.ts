import { filtrarJugadas } from "../partidos/buscar";
import {
  duracionDe,
  marcador,
  resumen,
  tiemposDeRecuperacion,
  TRAMO_S,
} from "../partidos/estadisticas";
import { EVENTOS, type Evento, type Partido, type TipoEvento } from "../partidos/partido";
import { entenderPregunta, type Consulta, type Minutos } from "./entender";
import { crearInforme, type Informe } from "./informe";
import { resumenDeGrupo } from "./grupo";
import { balonesLargos, buscarPatrones, precedidasDe, type Patron } from "./patrones";

export interface Tabla {
  readonly columnas: readonly string[];
  readonly filas: readonly (readonly string[])[];
}

export interface Respuesta {
  readonly texto: readonly string[];
  readonly tabla?: Tabla;
  readonly jugadas?: readonly Evento[];
  readonly patrones?: readonly Patron[];
  readonly informe?: Informe;
  readonly sugerencias?: readonly string[];
}

export interface Contexto {
  readonly partidos: readonly Partido[];
  readonly eventos: readonly Evento[];
  /** null = todos los partidos. */
  readonly partidoId: string | null;
}

export const SUGERENCIAS_PARTIDO = [
  "Hazme el informe del partido",
  "¿Qué patrones se repiten?",
  "¿Quién pierde más balones?",
  "¿Cuántas pérdidas en campo propio en la 2ª parte?",
  "¿Cuántos balones largos hemos enviado y cuántos hemos ganado?",
  "¿En qué tramo nos llegan más?",
  "Compara la 1ª y la 2ª parte",
  "¿Cuánto tardamos en recuperar tras perder?",
];

export const SUGERENCIAS_TODOS = [
  "¿Cómo evolucionamos partido a partido?",
  "¿Quién recupera más balones?",
  "¿Qué patrones se repiten?",
  "¿Cuántos goles hemos encajado tras córner?",
  "¿Quién es el máximo goleador?",
  "¿En qué tramo perdemos más balones?",
];

const coma = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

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

function enMinutos(e: Evento, minutos: Minutos | undefined, ctx: Contexto): boolean {
  if (!minutos) return true;
  if ("ultimos" in minutos) {
    const p = ctx.partidos.find((x) => x.id === e.partidoId);
    const dur = p ? duracionDe(p, ctx.eventos, e.parte) : 0;
    return e.t >= dur - minutos.ultimos * 60;
  }
  return e.t >= minutos.desde * 60 && e.t < minutos.hasta * 60;
}

function detalle(c: Consulta): string {
  const partes: string[] = [];
  if (c.trasCorner) partes.push("tras córner");
  if (c.filtro.rapidoS !== undefined) partes.push(`antes de ${c.filtro.rapidoS} s de su posesión`);
  if (c.filtro.etiqueta) partes.push(`con ${c.filtro.etiqueta}`);
  if (c.filtro.zona) partes.push(c.filtro.zona === "propio" ? "en campo propio" : "en campo rival");
  if (c.filtro.dorsal !== undefined) partes.push(`del #${c.filtro.dorsal}`);
  if (c.filtro.parte) partes.push(`en la ${c.filtro.parte}ª parte`);
  if (c.minutos) {
    partes.push(
      "ultimos" in c.minutos
        ? `en los últimos ${c.minutos.ultimos} minutos`
        : `entre el minuto ${c.minutos.desde} y el ${c.minutos.hasta}`,
    );
  }
  return partes.length ? ` ${partes.join(" ")}` : "";
}

function ayuda(ctx: Contexto): Respuesta {
  return {
    texto: [
      "Soy el analista de la app. Miro las jugadas que has etiquetado y te respondo con los datos exactos.",
      "Pregúntame cuántas jugadas de un tipo hay (por parte, zona, dorsal o minutos), quién hace más, en qué tramo, que compare las partes, por los patrones que se repiten o que te haga el informe del partido.",
    ],
    sugerencias: ctx.partidoId ? SUGERENCIAS_PARTIDO : SUGERENCIAS_TODOS,
  };
}

/** Responde a una pregunta con los datos de un partido (o de todos). */
export function responder(pregunta: string, ctx: Contexto): Respuesta {
  const c = entenderPregunta(pregunta);
  const partidos = ctx.partidoId
    ? ctx.partidos.filter((p) => p.id === ctx.partidoId)
    : ctx.partidos;
  const ids = new Set(partidos.map((p) => p.id));
  const todos = ctx.eventos.filter((e) => ids.has(e.partidoId));
  const ambito = ctx.partidoId ? "este partido" : `los ${partidos.length} partidos`;
  const partido = ctx.partidoId ? partidos[0] : undefined;

  if (todos.length === 0 && c.intencion !== "ayuda") {
    return {
      texto: [
        ctx.partidoId
          ? "Este partido aún no tiene jugadas etiquetadas. Etiquétalas con la botonera y vuelve a preguntarme."
          : "Aún no hay jugadas. Pulsa «Añadir vídeo», marca las jugadas con la botonera mientras lo ves y vuelve a preguntarme.",
      ],
    };
  }

  let elegidas = filtrarJugadas(todos, c.filtro).filter(
    (e) => !e.tipo.startsWith("posesion") && enMinutos(e, c.minutos, ctx),
  );
  if (c.trasCorner) {
    const validas = new Set([
      ...precedidasDe(todos, ["golRival", "parada", "tiroRivalFuera"], ["cornerRival"], 20),
      ...precedidasDe(todos, ["gol", "tiroPuerta", "tiroFuera"], ["corner"], 20),
    ]);
    elegidas = elegidas.filter((e) => validas.has(e));
  }
  const nombre = nombreDe(c.filtro.tipos);

  switch (c.intencion) {
    case "ayuda":
      return ayuda(ctx);

    case "informe":
    case "fuertes":
    case "mejorar": {
      if (!partido) {
        return {
          ...evolucion(partidos, todos),
          texto: [
            "El informe completo es por partido: elige uno arriba. Mientras, así vais partido a partido:",
          ],
        };
      }
      const inf = crearInforme(partido, todos);
      if (c.intencion === "fuertes") {
        return {
          texto: inf.fuertes.length
            ? inf.fuertes
            : ["No veo nada que destaque claramente a favor con lo etiquetado."],
        };
      }
      if (c.intencion === "mejorar") {
        return {
          texto: inf.mejorar.length
            ? inf.mejorar
            : ["No veo ningún problema claro con lo etiquetado."],
          ...(inf.recomendaciones.length
            ? { informe: { ...inf, resumen: [], fuertes: [], jugadores: [], patrones: [] } }
            : {}),
        };
      }
      return { texto: [`${inf.resultado}.`], informe: inf };
    }

    case "patrones": {
      const patrones = buscarPatrones(todos, partido).filter((p) =>
        c.filtro.dorsal === undefined ? true : p.jugadas.some((e) => e.dorsal === c.filtro.dorsal),
      );
      return patrones.length
        ? {
            texto: [
              `He encontrado ${patrones.length} ${patrones.length === 1 ? "cosa que se repite" : "cosas que se repiten"} en ${ambito}:`,
            ],
            patrones,
          }
        : {
            texto: [
              "Con lo etiquetado no veo patrones claros. Cuantas más jugadas etiquetes (con zona y dorsal), más cosas encuentro.",
            ],
          };
    }

    case "evolucion":
      return evolucion(partidos, todos);

    case "comparar": {
      if (!partido) return { texto: ["Elige un partido para comparar sus dos partes."] };
      const [a, b] = [resumen(partido, todos, 1), resumen(partido, todos, 2)];
      const filas: string[][] = [
        ["Goles", `${a.goles.nosotros}–${a.goles.rival}`, `${b.goles.nosotros}–${b.goles.rival}`],
        [
          "Posesión",
          a.posesion === null ? "—" : `${a.posesion} %`,
          b.posesion === null ? "—" : `${b.posesion} %`,
        ],
        [
          "Tiros (a puerta)",
          `${a.tiros.nosotros.total} (${a.tiros.nosotros.aPuerta})`,
          `${b.tiros.nosotros.total} (${b.tiros.nosotros.aPuerta})`,
        ],
        ["Tiros en contra", String(a.tiros.rival.total), String(b.tiros.rival.total)],
        [
          "Pérdidas (campo propio)",
          `${a.perdidas.total} (${a.perdidas.propio})`,
          `${b.perdidas.total} (${b.perdidas.propio})`,
        ],
        [
          "Recuperaciones (campo rival)",
          `${a.recuperaciones.total} (${a.recuperaciones.rival})`,
          `${b.recuperaciones.total} (${b.recuperaciones.rival})`,
        ],
        [
          "Recuperación tras pérdida",
          a.recuperacionMedia === null ? "—" : `${coma(a.recuperacionMedia)} s`,
          b.recuperacionMedia === null ? "—" : `${coma(b.recuperacionMedia)} s`,
        ],
      ];
      const frases: string[] = [];
      const dif = (nombreFila: string, x: number, y: number, maloSiSube: boolean) => {
        if (Math.max(x, y) < 2 || x === y) return;
        const sube = y > x;
        const tono = sube === maloSiSube ? "peor" : "mejor";
        frases.push(`${nombreFila}: ${x} en la 1ª y ${y} en la 2ª (${tono}).`);
      };
      dif("Pérdidas", a.perdidas.total, b.perdidas.total, true);
      dif("Recuperaciones", a.recuperaciones.total, b.recuperaciones.total, false);
      dif("Tiros a favor", a.tiros.nosotros.total, b.tiros.nosotros.total, false);
      dif("Tiros en contra", a.tiros.rival.total, b.tiros.rival.total, true);
      return {
        texto: frases.length ? frases : ["Las dos partes fueron parecidas en lo etiquetado."],
        tabla: { columnas: ["", "1ª parte", "2ª parte"], filas },
      };
    }

    case "balonesLargos": {
      const base = c.filtro.parte ? todos.filter((e) => e.parte === c.filtro.parte) : todos;
      const bl = balonesLargos(base);
      const rival = todos.filter((e) => e.tipo === "balonLargoRival").length;
      return {
        texto: [
          `En ${ambito} habéis enviado ${bl.enviados} balones largos${detalle(c)}: unos ${bl.ganados} se ganaron y ${bl.perdidos.length} acabaron en pérdida enseguida (estimado por la jugada siguiente).`,
          `El rival os envió ${rival} balones largos.`,
        ],
        jugadas: base.filter((e) => e.tipo === "balonLargo"),
      };
    }

    case "posesion": {
      if (partido) {
        const [t, a, b] = [
          resumen(partido, todos),
          resumen(partido, todos, 1),
          resumen(partido, todos, 2),
        ];
        if (t.posesion === null) {
          return {
            texto: [
              "No hay jugadas suficientes para estimar la posesión (usa pérdida, recuperación o «balón nuestro/suyo»).",
            ],
          };
        }
        return {
          texto: [
            `Posesión estimada: ${t.posesion} % (${a.posesion ?? "—"} % en la 1ª y ${b.posesion ?? "—"} % en la 2ª).`,
            "Se estima con las jugadas que cambian el balón; cuantas más etiquetes, más exacta.",
          ],
        };
      }
      const filas = partidos.map((p) => {
        const r = resumen(
          p,
          todos.filter((e) => e.partidoId === p.id),
        );
        return [`vs ${p.rival}`, r.posesion === null ? "—" : `${r.posesion} %`];
      });
      return {
        texto: ["Posesión estimada por partido:"],
        tabla: { columnas: ["Partido", "Posesión"], filas },
      };
    }

    case "recuperacion": {
      const tiempos = partidos.flatMap((p) => {
        const ev = todos.filter((e) => e.partidoId === p.id);
        return c.filtro.parte
          ? tiemposDeRecuperacion(ev, c.filtro.parte)
          : [...tiemposDeRecuperacion(ev, 1), ...tiemposDeRecuperacion(ev, 2)];
      });
      if (!tiempos.length) {
        return {
          texto: ["No hay ninguna pérdida seguida de una recuperación etiquetada todavía."],
        };
      }
      const media = tiempos.reduce((s, x) => s + x, 0) / tiempos.length;
      const extra: string[] = [];
      if (partido && !c.filtro.parte) {
        const [a, b] = [
          resumen(partido, todos, 1).recuperacionMedia,
          resumen(partido, todos, 2).recuperacionMedia,
        ];
        if (a !== null && b !== null)
          extra.push(`En la 1ª parte ${coma(a)} s y en la 2ª ${coma(b)} s.`);
      }
      return {
        texto: [
          `Tras perder, recuperáis el balón en ${coma(media)} s de media${detalle(c)} (${tiempos.length} recuperaciones medidas).`,
          ...extra,
        ],
        jugadas: elegidas.filter((e) => e.tipo === "perdida"),
      };
    }

    case "ranking": {
      const conDorsal = elegidas.filter((e) => e.dorsal !== undefined);
      if (!conDorsal.length) {
        return {
          texto: [
            `No hay ${nombre}${detalle(c)} con dorsal asignado. Al etiquetar, toca el dorsal en «Última jugada».`,
          ],
        };
      }
      const cuenta = new Map<number, number>();
      for (const e of conDorsal) cuenta.set(e.dorsal!, (cuenta.get(e.dorsal!) ?? 0) + 1);
      const orden = [...cuenta.entries()].sort((a, b) => b[1] - a[1]);
      const nombres = new Map<number, string>();
      for (const p of partidos)
        for (const cv of p.convocatoria) if (cv.nombre) nombres.set(cv.dorsal, cv.nombre);
      const quien = (d: number) => `#${d}${nombres.get(d) ? ` ${nombres.get(d)}` : ""}`;
      const [primero] = orden;
      const empatados = orden.filter((x) => x[1] === primero![1]);
      return {
        texto: [
          empatados.length > 1
            ? `Empatados con ${primero![1]} ${nombre}${detalle(c)}: ${empatados.map((x) => quien(x[0])).join(", ")}.`
            : `El que más ${nombre}${detalle(c)}: ${quien(primero![0])} con ${primero![1]}.`,
        ],
        tabla: {
          columnas: ["Jugador", nombre],
          filas: orden.slice(0, 8).map(([d, n]) => [quien(d), String(n)]),
        },
        jugadas: conDorsal.filter((e) => e.dorsal === primero![0]),
      };
    }

    case "cuando": {
      const grupos = new Map<string, { parte: 1 | 2; desde: number; n: number }>();
      for (const e of elegidas) {
        const desde = Math.floor(e.t / TRAMO_S) * TRAMO_S;
        const k = `${e.parte}-${desde}`;
        const g = grupos.get(k) ?? { parte: e.parte, desde, n: 0 };
        g.n += 1;
        grupos.set(k, g);
      }
      const orden = [...grupos.values()].sort((a, b) => a.parte - b.parte || a.desde - b.desde);
      if (!orden.length) return { texto: [`No hay ${nombre}${detalle(c)} en ${ambito}.`] };
      const max = orden.reduce((m, g) => (g.n > m.n ? g : m));
      const tramo = (g: { parte: number; desde: number }) =>
        `${g.parte}ª parte, min ${g.desde / 60}–${(g.desde + TRAMO_S) / 60}`;
      return {
        texto: [`El tramo con más ${nombre}${detalle(c)} fue la ${tramo(max)} (${max.n}).`],
        tabla: { columnas: ["Tramo", nombre], filas: orden.map((g) => [tramo(g), String(g.n)]) },
        jugadas: elegidas.filter(
          (e) => e.parte === max.parte && Math.floor(e.t / TRAMO_S) * TRAMO_S === max.desde,
        ),
      };
    }

    case "jugadas":
      return {
        texto: [
          elegidas.length
            ? `He encontrado ${elegidas.length} ${elegidas.length === 1 ? "jugada" : "jugadas"}${c.filtro.tipos ? ` (${nombre})` : ""}${detalle(c)}.`
            : `No hay ${nombre}${detalle(c)} en ${ambito}.`,
          ...resumenDeGrupo(elegidas, todos),
        ],
        jugadas: elegidas,
      };

    case "contar": {
      if (!c.filtro.tipos) return ayuda(ctx);
      const n = elegidas.length;
      const extra: string[] = [];
      if (!c.filtro.parte && ctx.partidoId) {
        const p1 = elegidas.filter((e) => e.parte === 1).length;
        extra.push(`${p1} en la 1ª parte y ${n - p1} en la 2ª`);
      }
      const conZona = c.filtro.tipos.some((t) => EVENTOS[t].conZona);
      if (conZona && !c.filtro.zona) {
        const propio = elegidas.filter((e) => e.zona === "propio").length;
        const rival = elegidas.filter((e) => e.zona === "rival").length;
        if (propio + rival > 0) extra.push(`${propio} en campo propio y ${rival} en campo rival`);
      }
      if (!ctx.partidoId && partidos.length > 1) {
        extra.push(`${coma(n / partidos.length)} por partido`);
      }
      return {
        texto: [
          `En ${ambito} hay ${n} ${nombre}${detalle(c)}${extra.length ? ` (${extra.join("; ")})` : ""}.`,
        ],
        jugadas: elegidas,
      };
    }
  }
}

function evolucion(partidos: readonly Partido[], eventos: readonly Evento[]): Respuesta {
  const orden = [...partidos].sort((a, b) => a.fecha - b.fecha);
  if (orden.length < 2) {
    return { texto: ["Para ver la evolución hacen falta al menos dos partidos etiquetados."] };
  }
  const datos = orden.map((p) => {
    const ev = eventos.filter((e) => e.partidoId === p.id);
    return { p, r: resumen(p, ev), m: marcador(ev) };
  });
  const filas = datos.map(({ p, r, m }) => [
    `vs ${p.rival}`,
    `${m.nosotros}–${m.rival}`,
    String(r.perdidas.total),
    String(r.recuperaciones.total),
    `${r.tiros.nosotros.total}/${r.tiros.rival.total}`,
    r.posesion === null ? "—" : `${r.posesion} %`,
  ]);
  const ultimo = datos[datos.length - 1]!;
  const previos = datos.slice(0, -1);
  const mediaDe = (f: (x: (typeof datos)[number]) => number) =>
    previos.reduce((s, x) => s + f(x), 0) / previos.length;
  const frases: string[] = [];
  const comparar = (
    nombre: string,
    f: (x: (typeof datos)[number]) => number,
    maloSiSube: boolean,
  ) => {
    const antes = mediaDe(f);
    const ahora = f(ultimo);
    if (Math.abs(ahora - antes) < 1.5) return;
    const sube = ahora > antes;
    frases.push(
      `${nombre}: ${ahora} en el último partido frente a ${coma(antes)} de media antes (${sube === maloSiSube ? "peor" : "mejor"}).`,
    );
  };
  comparar("Pérdidas", (x) => x.r.perdidas.total, true);
  comparar("Recuperaciones", (x) => x.r.recuperaciones.total, false);
  comparar("Tiros en contra", (x) => x.r.tiros.rival.total, true);
  comparar("Tiros a favor", (x) => x.r.tiros.nosotros.total, false);
  return {
    texto: frases.length ? frases : ["El último partido está en la línea de los anteriores."],
    tabla: {
      columnas: ["Partido", "Resultado", "Pérdidas", "Recup.", "Tiros a favor/contra", "Posesión"],
      filas,
    },
  };
}
