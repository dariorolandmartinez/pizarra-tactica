import { nuevoId } from "../util/id";
import { crearCampo, factorTamano, type Elemento, type Pizarra } from "../model/pizarra";
import {
  cambiarCampo,
  crearZona,
  vaciar,
  type PizarraEditable,
  type Receta,
} from "../model/operaciones";
import { colocar, type FichaPlan } from "./generar";
import type { PlanAsistente } from "./plan";

/** Dorsales libres de un color, empezando en `desde` (los porteros llevan el 1). */
function repartirDorsales(
  elementos: readonly Elemento[],
  fichas: readonly FichaPlan[],
): (string | undefined)[] {
  const usados = new Map<string, Set<number>>();
  const usar = (color: string, n: number) => {
    const k = color.toLowerCase();
    if (!usados.has(k)) usados.set(k, new Set());
    usados.get(k)!.add(n);
  };
  for (const e of elementos) {
    const n = Number(e.dorsal);
    if (e.tipo === "jugador" && Number.isInteger(n) && n > 0) usar(e.color, n);
  }
  const libre = (color: string, desde: number) => {
    const set = usados.get(color.toLowerCase());
    let n = desde;
    while (set?.has(n)) n += 1;
    usar(color, n);
    return String(n);
  };
  const conPortero = new Set(fichas.filter((f) => f.portero).map((f) => f.equipo));
  return fichas.map((f) =>
    f.tipo !== "jugador"
      ? undefined
      : f.portero
        ? libre(f.color, 1)
        : libre(f.color, f.equipo && conPortero.has(f.equipo) ? 2 : 1),
  );
}

export interface ResultadoAsistente {
  receta: Receta;
  avisos: string[];
}

/**
 * Receta que coloca el plan en la pizarra (una sola acción para deshacer). Con `reemplazar` se
 * vacía antes; si no, se añade a lo que hay.
 */
export function recetaAsistente(
  doc: Pizarra,
  plan: PlanAsistente,
  reemplazar: boolean,
): ResultadoAsistente {
  const campo = plan.campo && plan.campo !== doc.campo.tipo ? crearCampo(plan.campo) : doc.campo;
  const { fichas, zonas, vista, avisos } = colocar(plan, campo);
  const receta: Receta = (p) => {
    if (reemplazar) vaciar(p);
    if (campo !== doc.campo) cambiarCampo(campo)(p);
    if (p.vista !== vista) p.vista = vista;
    const dorsales = repartirDorsales(p.elementos, fichas);
    fichas.forEach((f, i) => {
      const dorsal = dorsales[i];
      p.elementos.push({
        id: nuevoId(),
        tipo: f.tipo,
        x: f.x,
        y: f.y,
        rotacion: f.rotacion ?? 0,
        escala: 1,
        color: f.color,
        ...(dorsal ? { dorsal } : {}),
      });
    });
    const factor = factorTamano(campo);
    for (const z of zonas) p.zonas.push(crearZona("rect", z.a, z.b, factor));
  };
  return { receta, avisos };
}

/** Cómo quedaría la pizarra (para la vista previa); no toca el documento original. */
export function previsualizar(doc: Pizarra, plan: PlanAsistente, reemplazar: boolean): Pizarra {
  const copia = structuredClone(doc) as PizarraEditable;
  recetaAsistente(doc, plan, reemplazar).receta(copia);
  return copia as Pizarra;
}
