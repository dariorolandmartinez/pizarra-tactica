import type { Vec2 } from "../geometry/vec";
import { nuevoId } from "../util/id";
import { siguienteDorsal, type Preset } from "./elementos";
import type {
  Campo,
  Elemento,
  Flecha,
  Orientacion,
  Pizarra,
  Texto,
  TipoFlecha,
  Vista,
} from "./pizarra";

/**
 * Operaciones de edición como «recetas» que modifican un borrador. El store las envuelve con
 * Immer (produceWithPatches) para tener deshacer/rehacer; en los tests se aplican sobre una copia.
 */
type Editable<T> = {
  -readonly [K in keyof T]: T[K] extends ReadonlyArray<infer U>
    ? Editable<U>[]
    : T[K] extends object
      ? Editable<T[K]>
      : T[K];
};
export type PizarraEditable = Editable<Pizarra>;
export type Receta = (p: PizarraEditable) => void;

export type ClaseObjeto = "elemento" | "flecha" | "texto";

export function buscarObjeto(
  p: Pizarra,
  id: string,
):
  | { clase: "elemento"; obj: Elemento }
  | { clase: "flecha"; obj: Flecha }
  | { clase: "texto"; obj: Texto }
  | null {
  const e = p.elementos.find((x) => x.id === id);
  if (e) return { clase: "elemento", obj: e };
  const f = p.flechas.find((x) => x.id === id);
  if (f) return { clase: "flecha", obj: f };
  const t = p.textos.find((x) => x.id === id);
  if (t) return { clase: "texto", obj: t };
  return null;
}

/** Elemento nuevo a partir de un preset de la paleta (los jugadores reciben el dorsal libre). */
export function crearElemento(p: Pizarra, preset: Preset, pos: Vec2): Elemento {
  // Las porterías se colocan con la boca mirando hacia el centro del campo.
  const porteria = preset.tipo === "porteria" || preset.tipo === "miniPorteria";
  const rotacion = porteria ? (pos.x >= p.campo.largo / 2 ? 90 : 270) : 0;
  const base: Elemento = {
    id: nuevoId(),
    tipo: preset.tipo,
    x: pos.x,
    y: pos.y,
    rotacion,
    escala: 1,
    color: preset.color,
  };
  return preset.tipo === "jugador"
    ? { ...base, dorsal: siguienteDorsal(p.elementos, preset.color) }
    : base;
}

export function crearFlecha(tipo: TipoFlecha, desde: Vec2, hasta: Vec2, color = "#ffffff"): Flecha {
  return { id: nuevoId(), tipo, desde, hasta, color };
}

export function crearTexto(texto: string, pos: Vec2, color = "#ffffff"): Texto {
  return { id: nuevoId(), x: pos.x, y: pos.y, texto, rotacion: 0, escala: 1, color };
}

export const anadirElemento =
  (e: Elemento): Receta =>
  (p) => {
    p.elementos.push({ ...e });
  };

export const anadirFlecha =
  (f: Flecha): Receta =>
  (p) => {
    p.flechas.push(structuredClone(f) as PizarraEditable["flechas"][number]);
  };

export const anadirTexto =
  (t: Texto): Receta =>
  (p) => {
    p.textos.push({ ...t });
  };

export type CambiosElemento = Partial<Omit<Elemento, "id" | "tipo">>;
export type CambiosFlecha = Partial<Omit<Flecha, "id">>;
export type CambiosTexto = Partial<Omit<Texto, "id">>;

export const actualizarElemento =
  (id: string, cambios: CambiosElemento): Receta =>
  (p) => {
    const e = p.elementos.find((x) => x.id === id);
    if (e) Object.assign(e, cambios);
  };

export const actualizarFlecha =
  (id: string, cambios: CambiosFlecha): Receta =>
  (p) => {
    const f = p.flechas.find((x) => x.id === id);
    if (!f) return;
    for (const [k, v] of Object.entries(cambios)) {
      if (v === undefined) delete (f as Record<string, unknown>)[k];
      else (f as Record<string, unknown>)[k] = structuredClone(v);
    }
  };

export const actualizarTexto =
  (id: string, cambios: CambiosTexto): Receta =>
  (p) => {
    const t = p.textos.find((x) => x.id === id);
    if (t) Object.assign(t, cambios);
  };

/** Cambia el color de cualquier objeto (elemento, flecha o texto). */
export const cambiarColor =
  (id: string, color: string): Receta =>
  (p) => {
    for (const lista of [p.elementos, p.flechas, p.textos]) {
      const o = lista.find((x) => x.id === id);
      if (o) o.color = color;
    }
  };

/** Desplaza objetos (elementos, textos y flechas completas) en metros. */
export const desplazar =
  (ids: readonly string[], d: Vec2): Receta =>
  (p) => {
    const set = new Set(ids);
    for (const e of p.elementos)
      if (set.has(e.id)) Object.assign(e, { x: e.x + d.x, y: e.y + d.y });
    for (const t of p.textos) if (set.has(t.id)) Object.assign(t, { x: t.x + d.x, y: t.y + d.y });
    for (const f of p.flechas) {
      if (!set.has(f.id)) continue;
      f.desde = { x: f.desde.x + d.x, y: f.desde.y + d.y };
      f.hasta = { x: f.hasta.x + d.x, y: f.hasta.y + d.y };
      if (f.control) f.control = { x: f.control.x + d.x, y: f.control.y + d.y };
    }
  };

export const borrar =
  (ids: readonly string[]): Receta =>
  (p) => {
    const set = new Set(ids);
    // Solo se reasigna la lista si cambia, para no crear pasos vacíos en el historial.
    if (p.elementos.some((x) => set.has(x.id)))
      p.elementos = p.elementos.filter((x) => !set.has(x.id));
    if (p.flechas.some((x) => set.has(x.id))) p.flechas = p.flechas.filter((x) => !set.has(x.id));
    if (p.textos.some((x) => set.has(x.id))) p.textos = p.textos.filter((x) => !set.has(x.id));
  };

/**
 * Duplica objetos desplazados un poco. Los jugadores copiados reciben un dorsal libre.
 * Devuelve la receta y los ids nuevos (para seleccionarlos).
 */
export function duplicar(
  p: Pizarra,
  ids: readonly string[],
  d: Vec2,
): { receta: Receta; nuevos: string[] } {
  const nuevos: string[] = [];
  const elementos: Elemento[] = [];
  const flechas: Flecha[] = [];
  const textos: Texto[] = [];
  const todos = [...p.elementos];
  for (const id of ids) {
    const o = buscarObjeto(p, id);
    if (!o) continue;
    const nuevoIdObj = nuevoId();
    nuevos.push(nuevoIdObj);
    if (o.clase === "elemento") {
      const copia: Elemento = { ...o.obj, id: nuevoIdObj, x: o.obj.x + d.x, y: o.obj.y + d.y };
      const final =
        copia.tipo === "jugador"
          ? { ...copia, dorsal: siguienteDorsal(todos, copia.color) }
          : copia;
      todos.push(final);
      elementos.push(final);
    } else if (o.clase === "texto") {
      textos.push({ ...o.obj, id: nuevoIdObj, x: o.obj.x + d.x, y: o.obj.y + d.y });
    } else {
      const f = o.obj;
      flechas.push({
        ...f,
        id: nuevoIdObj,
        desde: { x: f.desde.x + d.x, y: f.desde.y + d.y },
        hasta: { x: f.hasta.x + d.x, y: f.hasta.y + d.y },
        ...(f.control ? { control: { x: f.control.x + d.x, y: f.control.y + d.y } } : {}),
      });
    }
  }
  return {
    nuevos,
    receta: (borrador) => {
      for (const e of elementos) anadirElemento(e)(borrador);
      for (const f of flechas) anadirFlecha(f)(borrador);
      for (const t of textos) anadirTexto(t)(borrador);
    },
  };
}

/**
 * Cambia el tipo o las medidas del campo. Todo lo colocado se reescala en proporción, para que
 * el ejercicio conserve su forma (p. ej. al pasar de fútbol 11 a fútbol 7).
 */
export const cambiarCampo =
  (nuevo: Campo): Receta =>
  (p) => {
    const sx = nuevo.largo / p.campo.largo;
    const sy = nuevo.ancho / p.campo.ancho;
    const esc = (v: Vec2) => ({ x: v.x * sx, y: v.y * sy });
    for (const e of p.elementos) Object.assign(e, esc(e));
    for (const t of p.textos) Object.assign(t, esc(t));
    for (const f of p.flechas) {
      f.desde = esc(f.desde);
      f.hasta = esc(f.hasta);
      if (f.control) f.control = esc(f.control);
    }
    p.campo = { ...nuevo };
  };

export const cambiarVista =
  (vista: Vista): Receta =>
  (p) => {
    p.vista = vista;
  };

export const cambiarOrientacion =
  (orientacion: Orientacion): Receta =>
  (p) => {
    p.orientacion = orientacion;
  };

/** Quita todo lo colocado (se puede deshacer). Conserva campo, vista y orientación. */
export const vaciar: Receta = (p) => {
  if (p.elementos.length) p.elementos = [];
  if (p.flechas.length) p.flechas = [];
  if (p.textos.length) p.textos = [];
};

export function estaVacia(p: Pizarra): boolean {
  return p.elementos.length === 0 && p.flechas.length === 0 && p.textos.length === 0;
}
