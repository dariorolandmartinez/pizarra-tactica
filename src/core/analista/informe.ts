import { marcador, porDorsal, resumen } from "../partidos/estadisticas";
import type { Evento, Partido } from "../partidos/partido";
import { balonesLargos, buscarPatrones, type Patron } from "./patrones";

/** Ejercicio recomendado: la frase se pasa al asistente de la pizarra para montarlo. */
export interface Recomendacion {
  readonly titulo: string;
  readonly texto: string;
  readonly frase: string;
}

export interface Informe {
  readonly titulo: string;
  readonly resultado: string;
  readonly resumen: readonly string[];
  readonly fuertes: readonly string[];
  readonly mejorar: readonly string[];
  readonly jugadores: readonly string[];
  readonly patrones: readonly Patron[];
  readonly recomendaciones: readonly Recomendacion[];
}

const coma = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

/** Informe del partido escrito a partir de las jugadas etiquetadas. */
export function crearInforme(partido: Partido, eventos: readonly Evento[]): Informe {
  const ev = eventos.filter((e) => e.partidoId === partido.id);
  const r = resumen(partido, ev);
  const r1 = resumen(partido, ev, 1);
  const r2 = resumen(partido, ev, 2);
  const m = marcador(ev);
  const f7 = partido.campo === "f7";
  const resultadoTexto =
    m.nosotros > m.rival ? "Victoria" : m.nosotros < m.rival ? "Derrota" : "Empate";

  const lineas: string[] = [];
  if (r.posesion !== null) {
    lineas.push(
      `Posesión estimada del ${r.posesion} %${
        r1.posesion !== null && r2.posesion !== null
          ? ` (${r1.posesion} % en la 1ª y ${r2.posesion} % en la 2ª)`
          : ""
      }.`,
    );
  }
  lineas.push(
    `Tiros: ${r.tiros.nosotros.total} a favor (${r.tiros.nosotros.aPuerta} a puerta) y ${r.tiros.rival.total} en contra (${r.tiros.rival.aPuerta} a puerta).`,
  );
  if (r.perdidas.total || r.recuperaciones.total) {
    lineas.push(
      `${r.perdidas.total} pérdidas (${r.perdidas.propio} en campo propio) y ${r.recuperaciones.total} recuperaciones (${r.recuperaciones.rival} en campo rival).`,
    );
  }
  if (r.recuperacionMedia !== null) {
    lineas.push(`Tras perder, recuperáis el balón en ${coma(r.recuperacionMedia)} s de media.`);
  }
  if (r.corners.nosotros || r.corners.rival) {
    lineas.push(`Córners: ${r.corners.nosotros} a favor y ${r.corners.rival} en contra.`);
  }

  const fuertes: string[] = [];
  const mejorar: string[] = [];
  const recomendaciones: Recomendacion[] = [];
  const rec = (titulo: string, texto: string, frase: string) => {
    if (!recomendaciones.some((x) => x.titulo === titulo))
      recomendaciones.push({ titulo, texto, frase });
  };

  if (r.recuperaciones.total >= 4 && pct(r.recuperaciones.rival, r.recuperaciones.total) >= 40) {
    fuertes.push(
      `Presión alta: ${r.recuperaciones.rival} de ${r.recuperaciones.total} recuperaciones fueron en campo rival.`,
    );
  }
  if (r.recuperacionMedia !== null && r.recuperacionMedia <= 6) {
    fuertes.push(`Reacción rápida tras pérdida (${coma(r.recuperacionMedia)} s de media).`);
  }
  if (r.recuperacionMedia !== null && r.recuperacionMedia >= 12) {
    mejorar.push(`Tardáis en recuperar tras perder (${coma(r.recuperacionMedia)} s de media).`);
    rec(
      "Presión tras pérdida",
      "Rondo con transición: al perder, presión inmediata para recuperar en menos de 6 s.",
      f7 ? "rondo 5 contra 2" : "rondo 6 contra 3",
    );
  }
  if (r.perdidas.total >= 4 && pct(r.perdidas.propio, r.perdidas.total) >= 30) {
    mejorar.push(
      `Salida de balón: ${r.perdidas.propio} de ${r.perdidas.total} pérdidas fueron en campo propio.`,
    );
    rec(
      "Salida de balón bajo presión",
      "Salir jugando desde el portero con el rival presionando a pares.",
      f7
        ? "7 en 2-3-1 en medio campo y 5 presionando a pares"
        : "11 en 4-3-3 en medio campo y 8 presionando a pares",
    );
  }
  if (r.tiros.nosotros.total >= 5 && pct(r.tiros.nosotros.aPuerta, r.tiros.nosotros.total) < 40) {
    mejorar.push(
      `Puntería: solo ${r.tiros.nosotros.aPuerta} de ${r.tiros.nosotros.total} tiros fueron a puerta.`,
    );
    rec("Finalización", "Ataque contra defensa terminando en tiro.", "ataque 4 contra 3 y portero");
  } else if (
    r.tiros.nosotros.total >= 4 &&
    pct(r.tiros.nosotros.aPuerta, r.tiros.nosotros.total) >= 60
  ) {
    fuertes.push(
      `Buena puntería: ${r.tiros.nosotros.aPuerta} de ${r.tiros.nosotros.total} tiros a puerta.`,
    );
  }
  if (r.tiros.rival.total > r.tiros.nosotros.total && r.tiros.rival.total >= 4) {
    mejorar.push(
      `El rival tiró más (${r.tiros.rival.total}) que vosotros (${r.tiros.nosotros.total}).`,
    );
    rec(
      "Defensa del área",
      "Defensa organizada contra ataque con superioridad.",
      "ataque 4 contra 3 y portero",
    );
  } else if (r.tiros.nosotros.total >= r.tiros.rival.total + 3) {
    fuertes.push(
      `Dominio en ocasiones: ${r.tiros.nosotros.total} tiros a favor por ${r.tiros.rival.total} en contra.`,
    );
  }
  if (r.posesion !== null && r.posesion >= 55)
    fuertes.push(`Control del balón (${r.posesion} % de posesión).`);
  if (r.posesion !== null && r.posesion <= 40) {
    mejorar.push(`Poca posesión (${r.posesion} %).`);
    rec(
      "Conservar el balón",
      "Posesión en espacio reducido con superioridad.",
      f7 ? "posesion 4 contra 4" : "posesion 5 contra 5",
    );
  }
  if (r.corners.rival >= 4) mejorar.push(`Muchos córners en contra (${r.corners.rival}).`);
  const bl = balonesLargos(ev);
  if (bl.enviados >= 4 && pct(bl.perdidos.length, bl.enviados) >= 60) {
    mejorar.push(`Los balones largos se pierden (${bl.perdidos.length} de ${bl.enviados}).`);
  }

  const patrones = buscarPatrones(ev, partido);
  for (const p of patrones) {
    if (p.id === "perdidas-peligrosas") {
      mejorar.push(p.descripcion);
      rec(
        "Seguridad en la salida",
        "Asegurar el pase en zona de riesgo.",
        f7 ? "rondo 4 contra 2" : "rondo 5 contra 2",
      );
    }
    if (p.id === "robos-con-tiro") fuertes.push(p.descripcion);
    if (p.id === "inicio-partes") mejorar.push(p.descripcion);
  }

  const nombre = new Map(partido.convocatoria.map((c) => [c.dorsal, c.nombre]));
  const quien = (d: number) => `#${d}${nombre.get(d) ? ` (${nombre.get(d)})` : ""}`;
  const filas = porDorsal(ev);
  const jugadores: string[] = [];
  const top = (campo: "gol" | "recuperacion" | "perdida") =>
    [...filas].sort((a, b) => b.conteo[campo] - a.conteo[campo])[0];
  const goleador = top("gol");
  if (goleador && goleador.conteo.gol > 0) {
    jugadores.push(`Goles: ${quien(goleador.dorsal)} con ${goleador.conteo.gol}.`);
  }
  const recuperador = top("recuperacion");
  if (recuperador && recuperador.conteo.recuperacion >= 2) {
    jugadores.push(
      `Más recuperaciones: ${quien(recuperador.dorsal)} con ${recuperador.conteo.recuperacion}.`,
    );
  }
  const perdedor = top("perdida");
  if (perdedor && perdedor.conteo.perdida >= 3) {
    jugadores.push(
      `Más pérdidas: ${quien(perdedor.dorsal)} con ${perdedor.conteo.perdida} (${perdedor.perdidas.propio} en campo propio).`,
    );
  }

  return {
    titulo: `Informe · vs ${partido.rival}`,
    resultado: `${resultadoTexto} ${m.nosotros}–${m.rival}`,
    resumen: lineas,
    fuertes,
    mejorar,
    jugadores,
    patrones,
    recomendaciones,
  };
}

/** Informe en texto (para copiar o descargar). */
export function informeATexto(inf: Informe): string {
  const bloque = (titulo: string, xs: readonly string[]) =>
    xs.length ? `\n${titulo}\n${xs.map((x) => `• ${x}`).join("\n")}\n` : "";
  return [
    `${inf.titulo}\n${inf.resultado}\n`,
    bloque("Resumen", inf.resumen),
    bloque("Lo que funcionó", inf.fuertes),
    bloque("A mejorar", inf.mejorar),
    bloque("Jugadores", inf.jugadores),
    bloque(
      "Patrones",
      inf.patrones.map((p) =>
        p.tono === "info" ? p.descripcion : `${p.titulo}: ${p.descripcion}`,
      ),
    ),
    bloque(
      "Ejercicios recomendados",
      inf.recomendaciones.map((r) => `${r.titulo}: ${r.texto}`),
    ),
  ]
    .join("")
    .trim();
}
