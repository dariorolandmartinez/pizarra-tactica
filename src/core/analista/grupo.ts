import { EVENTOS, type Evento, type TipoEvento } from "../partidos/partido";

const TIROS: readonly TipoEvento[] = ["gol", "tiroPuerta", "tiroFuera"];
const TIROS_RIVAL: readonly TipoEvento[] = ["golRival", "parada", "tiroRivalFuera"];

/** ¿Pasa algo de `tipos` en los `segundos` siguientes a la jugada (misma parte)? */
function luego(
  todos: readonly Evento[],
  e: Evento,
  tipos: readonly TipoEvento[] | ((x: Evento) => boolean),
  segundos: number,
): boolean {
  const cumple = typeof tipos === "function" ? tipos : (x: Evento) => tipos.includes(x.tipo);
  return todos.some(
    (x) =>
      x.partidoId === e.partidoId &&
      x.parte === e.parte &&
      x.t > e.t &&
      x.t - e.t <= segundos &&
      x.id !== e.id &&
      cumple(x),
  );
}

const pierdeBalon = (x: Evento) =>
  x.tipo === "perdida" || EVENTOS[x.tipo].posesionDespues === "rival";

/**
 * Resumen de un grupo de jugadas: cuántas, cómo acabaron (pérdida en ≤ 10 s, tiro en ≤ 20 s,
 * tiro del rival en ≤ 20 s) y lo mismo para cada etiqueta («de las 7 con conducción, 5
 * acabaron en pérdida»).
 */
export function resumenDeGrupo(jugadas: readonly Evento[], todos: readonly Evento[]): string[] {
  if (jugadas.length === 0) return [];
  const lineas: string[] = [];
  const n = jugadas.length;
  const p1 = jugadas.filter((e) => e.parte === 1).length;
  if (p1 > 0 && p1 < n) lineas.push(`${p1} en la 1ª parte y ${n - p1} en la 2ª.`);
  const nuestras = jugadas.filter(
    (e) => EVENTOS[e.tipo].lado === "nosotros" && e.tipo !== "perdida",
  );
  const perdidas = jugadas.filter((e) => e.tipo === "perdida");
  const finales = (lista: readonly Evento[]) => {
    const enPerdida = lista.filter((e) => luego(todos, e, pierdeBalon, 10)).length;
    const enTiro = lista.filter((e) => luego(todos, e, TIROS, 20)).length;
    return { enPerdida, enTiro };
  };
  if (nuestras.length) {
    const f = finales(nuestras);
    lineas.push(
      `${f.enPerdida} de ${nuestras.length} acabaron en pérdida en menos de 10 s y ${f.enTiro} en tiro nuestro.`,
    );
  }
  if (perdidas.length) {
    const peligro = perdidas.filter((e) => luego(todos, e, TIROS_RIVAL, 20)).length;
    lineas.push(`${peligro} de ${perdidas.length} pérdidas acabaron en tiro del rival.`);
  }
  const etiquetas = new Map<string, Evento[]>();
  for (const e of jugadas) {
    for (const et of e.etiquetas ?? []) etiquetas.set(et, [...(etiquetas.get(et) ?? []), e]);
  }
  for (const [et, lista] of [...etiquetas.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const nuestrasEt = lista.filter((e) => e.tipo !== "perdida");
    const f = finales(nuestrasEt);
    lineas.push(
      `Con «${et}»: ${lista.length} de ${n}` +
        (nuestrasEt.length
          ? `; de ellas ${f.enPerdida} acabaron en pérdida y ${f.enTiro} en tiro.`
          : "."),
    );
  }
  return lineas;
}
