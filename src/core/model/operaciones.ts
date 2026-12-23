import type { Vec2 } from "../geometry/vec";
import { nuevoId } from "../util/id";
import type { NombreCapa } from "../tacticas/capas";
import { siguienteDorsal, type Preset } from "./elementos";
import {
  DURACION_PASO_S,
  crearPaso,
  type Campo,
  type DibujoLibre,
  type Elemento,
  type Flecha,
  type Orientacion,
  type Pizarra,
  type PosicionPaso,
  type Texto,
  type FormaZona,
  type TipoEjercicio,
  type TipoFlecha,
  type Vista,
  type Zona,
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

export type ClaseObjeto = "elemento" | "flecha" | "texto" | "zona" | "dibujo";

export function buscarObjeto(
  p: Pizarra,
  id: string,
):
  | { clase: "elemento"; obj: Elemento }
  | { clase: "flecha"; obj: Flecha }
  | { clase: "texto"; obj: Texto }
  | { clase: "zona"; obj: Zona }
  | { clase: "dibujo"; obj: DibujoLibre }
  | null {
  const e = p.elementos.find((x) => x.id === id);
  if (e) return { clase: "elemento", obj: e };
  const f = p.flechas.find((x) => x.id === id);
  if (f) return { clase: "flecha", obj: f };
  const t = p.textos.find((x) => x.id === id);
  if (t) return { clase: "texto", obj: t };
  const z = p.zonas.find((x) => x.id === id);
  if (z) return { clase: "zona", obj: z };
  const d = p.dibujos.find((x) => x.id === id);
  if (d) return { clase: "dibujo", obj: d };
  return null;
}

/** Posición y giro de un elemento en el paso `indice` (acumulando los pasos anteriores). */
export function posicionEnPaso(
  p: Pick<Pizarra, "pasos">,
  e: Pick<Elemento, "id" | "x" | "y" | "rotacion">,
  indice: number,
): { x: number; y: number; rotacion: number } {
  let x = e.x;
  let y = e.y;
  let rotacion = e.rotacion;
  const fin = Math.min(indice, p.pasos.length - 1);
  for (let k = 1; k <= fin; k++) {
    const o = p.pasos[k]!.posiciones[e.id];
    if (!o) continue;
    x = o.x;
    y = o.y;
    if (o.rotacion !== undefined) rotacion = o.rotacion;
  }
  return { x, y, rotacion };
}

/**
 * Coloca un elemento en el paso `indice`. En el primer paso cambia la colocación base; en los
 * demás guarda la posición solo para ese paso (y los siguientes que no lo muevan).
 */
export const moverEnPaso =
  (id: string, pos: { x: number; y: number; rotacion?: number }, indice: number): Receta =>
  (p) => {
    const e = p.elementos.find((x) => x.id === id);
    if (!e) return;
    if (indice <= 0 || indice >= p.pasos.length) {
      e.x = pos.x;
      e.y = pos.y;
      if (pos.rotacion !== undefined) e.rotacion = pos.rotacion;
      return;
    }
    const paso = p.pasos[indice]!;
    const previa = paso.posiciones[id];
    const rotacion = pos.rotacion ?? previa?.rotacion;
    // La carrera (curva, retardo, duración) se conserva al mover la llegada.
    const nueva: PosicionPaso = {
      ...previa,
      x: pos.x,
      y: pos.y,
      ...(rotacion === undefined ? {} : { rotacion }),
    };
    paso.posiciones[id] = nueva;
  };

export interface CambiosCarrera {
  /** null = recta. */
  readonly curva?: Vec2 | null;
  /** null = sale al empezar. */
  readonly retardo?: number | null;
  /** null = la duración del paso. */
  readonly duracion?: number | null;
}

/** Cambia la carrera de un elemento hacia el paso `indice` (≥ 1): curva, retardo y duración. */
export const cambiarCarrera =
  (id: string, indice: number, cambios: CambiosCarrera): Receta =>
  (p) => {
    const e = p.elementos.find((x) => x.id === id);
    if (!e || indice <= 0 || indice >= p.pasos.length) return;
    const paso = p.pasos[indice]!;
    const actual = paso.posiciones[id] ?? posicionEnPaso(p, e, indice);
    const o: { -readonly [K in keyof PosicionPaso]: PosicionPaso[K] } = { ...actual };
    if (cambios.curva !== undefined) {
      if (cambios.curva === null || (!cambios.curva.x && !cambios.curva.y)) delete o.curva;
      else o.curva = { x: cambios.curva.x, y: cambios.curva.y };
    }
    if (cambios.retardo !== undefined) {
      if (cambios.retardo === null || cambios.retardo <= 0) delete o.retardo;
      else o.retardo = Math.min(10, cambios.retardo);
    }
    if (cambios.duracion !== undefined) {
      if (cambios.duracion === null) delete o.duracion;
      else o.duracion = Math.min(10, Math.max(0.1, cambios.duracion));
    }
    paso.posiciones[id] = o;
  };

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

export function crearFlecha(
  tipo: TipoFlecha,
  desde: Vec2,
  hasta: Vec2,
  color = "#ffffff",
  paso?: string,
  anclas: { desdeId?: string | null; hastaId?: string | null } = {},
): Flecha {
  return {
    id: nuevoId(),
    tipo,
    desde,
    hasta,
    color,
    ...(paso ? { paso } : {}),
    ...(anclas.desdeId ? { desdeId: anclas.desdeId } : {}),
    ...(anclas.hastaId ? { hastaId: anclas.hastaId } : {}),
  };
}

export function crearTexto(texto: string, pos: Vec2, color = "#ffffff"): Texto {
  return { id: nuevoId(), x: pos.x, y: pos.y, texto, rotacion: 0, escala: 1, color };
}

/** Zona nueva. Si el rectángulo es muy pequeño (un toque), sale de tamaño estándar. */
export function crearZona(
  forma: FormaZona,
  a: Vec2,
  b: Vec2,
  factor: number,
  color = "#ffffff",
): Zona {
  let ancho = Math.abs(b.x - a.x);
  let alto = Math.abs(b.y - a.y);
  let x = (a.x + b.x) / 2;
  let y = (a.y + b.y) / 2;
  if (Math.max(ancho, alto) < 1.5 * factor) {
    ancho = (forma === "rect" ? 14 : 12) * factor;
    alto = (forma === "rect" ? 10 : 12) * factor;
    x = a.x;
    y = a.y;
  }
  return {
    id: nuevoId(),
    forma,
    x,
    y,
    ancho: Math.max(ancho, 0.5),
    alto: Math.max(alto, 0.5),
    rotacion: 0,
    color,
    discontinua: true,
    relleno: true,
  };
}

export function crearDibujo(
  puntos: readonly Vec2[],
  color = "#ffffff",
  paso?: string,
): DibujoLibre {
  return { id: nuevoId(), puntos: [...puntos], color, grosor: 1, ...(paso ? { paso } : {}) };
}

export const anadirDibujo =
  (d: DibujoLibre): Receta =>
  (p) => {
    p.dibujos.push(structuredClone(d) as PizarraEditable["dibujos"][number]);
  };

export const actualizarDibujo =
  (id: string, cambios: Partial<Omit<DibujoLibre, "id" | "puntos">>): Receta =>
  (p) => {
    const d = p.dibujos.find((x) => x.id === id);
    if (d) Object.assign(d, cambios);
  };

export const anadirZona =
  (z: Zona): Receta =>
  (p) => {
    p.zonas.push({ ...z });
  };

export type CambiosZona = Partial<Omit<Zona, "id">>;

export const actualizarZona =
  (id: string, cambios: CambiosZona): Receta =>
  (p) => {
    const z = p.zonas.find((x) => x.id === id);
    if (z) Object.assign(z, cambios);
  };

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
    for (const lista of [p.elementos, p.flechas, p.textos, p.zonas, p.dibujos]) {
      const o = lista.find((x) => x.id === id);
      if (o) o.color = color;
    }
  };

/** Desplaza objetos en metros. Los elementos se mueven en el paso `indice`. */
export const desplazar =
  (ids: readonly string[], d: Vec2, indice = 0): Receta =>
  (p) => {
    const set = new Set(ids);
    for (const e of p.elementos) {
      if (!set.has(e.id)) continue;
      const actual = posicionEnPaso(p, e, indice);
      moverEnPaso(e.id, { x: actual.x + d.x, y: actual.y + d.y }, indice)(p);
    }
    for (const t of p.textos) if (set.has(t.id)) Object.assign(t, { x: t.x + d.x, y: t.y + d.y });
    for (const z of p.zonas) if (set.has(z.id)) Object.assign(z, { x: z.x + d.x, y: z.y + d.y });
    for (const dib of p.dibujos) {
      if (set.has(dib.id)) dib.puntos = dib.puntos.map((q) => ({ x: q.x + d.x, y: q.y + d.y }));
    }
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
    if (p.zonas.some((x) => set.has(x.id))) p.zonas = p.zonas.filter((x) => !set.has(x.id));
    if (p.dibujos.some((x) => set.has(x.id))) p.dibujos = p.dibujos.filter((x) => !set.has(x.id));
    // Las flechas pegadas a lo que se borra se sueltan (se quedan donde estaba su centro).
    for (const f of p.flechas) {
      if (f.desdeId && set.has(f.desdeId)) delete (f as { desdeId?: string }).desdeId;
      if (f.hastaId && set.has(f.hastaId)) delete (f as { hastaId?: string }).hastaId;
    }
    for (const paso of p.pasos) {
      for (const id of Object.keys(paso.posiciones)) if (set.has(id)) delete paso.posiciones[id];
    }
  };

/**
 * Duplica objetos desplazados un poco. Los jugadores copiados reciben un dorsal libre.
 * Devuelve la receta y los ids nuevos (para seleccionarlos).
 */
export function duplicar(
  p: Pizarra,
  ids: readonly string[],
  d: Vec2,
  indice = 0,
): { receta: Receta; nuevos: string[] } {
  const nuevos: string[] = [];
  const elementos: Elemento[] = [];
  const flechas: Flecha[] = [];
  const textos: Texto[] = [];
  const zonas: Zona[] = [];
  const dibujos: DibujoLibre[] = [];
  const todos = [...p.elementos];
  for (const id of ids) {
    const o = buscarObjeto(p, id);
    if (!o) continue;
    const nuevoIdObj = nuevoId();
    nuevos.push(nuevoIdObj);
    if (o.clase === "elemento") {
      // La copia aparece donde está el original en el paso actual, en todos los pasos.
      const actual = posicionEnPaso(p, o.obj, indice);
      const copia: Elemento = {
        ...o.obj,
        id: nuevoIdObj,
        x: actual.x + d.x,
        y: actual.y + d.y,
        rotacion: actual.rotacion,
      };
      const final =
        copia.tipo === "jugador"
          ? { ...copia, dorsal: siguienteDorsal(todos, copia.color) }
          : copia;
      todos.push(final);
      elementos.push(final);
    } else if (o.clase === "texto") {
      textos.push({ ...o.obj, id: nuevoIdObj, x: o.obj.x + d.x, y: o.obj.y + d.y });
    } else if (o.clase === "zona") {
      zonas.push({ ...o.obj, id: nuevoIdObj, x: o.obj.x + d.x, y: o.obj.y + d.y });
    } else if (o.clase === "dibujo") {
      dibujos.push({
        ...o.obj,
        id: nuevoIdObj,
        puntos: o.obj.puntos.map((q) => ({ x: q.x + d.x, y: q.y + d.y })),
      });
    } else {
      // La copia va suelta (pegada a los mismos jugadores quedaría encima de la original).
      const { desdeId: _d, hastaId: _h, ...f } = o.obj;
      void _d;
      void _h;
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
      for (const z of zonas) anadirZona(z)(borrador);
      for (const dib of dibujos) anadirDibujo(dib)(borrador);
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
    for (const z of p.zonas) Object.assign(z, esc(z), { ancho: z.ancho * sx, alto: z.alto * sy });
    for (const dib of p.dibujos) dib.puntos = dib.puntos.map(esc);
    for (const f of p.flechas) {
      f.desde = esc(f.desde);
      f.hasta = esc(f.hasta);
      if (f.control) f.control = esc(f.control);
    }
    for (const paso of p.pasos) {
      for (const o of Object.values(paso.posiciones)) {
        Object.assign(o, esc(o));
        if (o.curva) o.curva = esc(o.curva);
      }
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
  if (p.zonas.length) p.zonas = [];
  if (p.dibujos.length) p.dibujos = [];
  if (p.pasos.length > 1) p.pasos = [p.pasos[0]!];
  p.pasos[0]!.posiciones = {};
};

export function estaVacia(p: Pizarra): boolean {
  return (
    p.elementos.length === 0 &&
    p.flechas.length === 0 &&
    p.textos.length === 0 &&
    p.zonas.length === 0 &&
    p.dibujos.length === 0
  );
}

/** Datos de la ficha del ejercicio. */
export const actualizarFicha =
  (datos: { nombre?: string; descripcion?: string; tipo?: TipoEjercicio }): Receta =>
  (p) => {
    if (datos.nombre !== undefined) p.nombre = datos.nombre.trim() || "Sin título";
    if (datos.descripcion !== undefined) p.descripcion = datos.descripcion;
    if (datos.tipo !== undefined) p.tipo = datos.tipo;
  };

/** Añade un paso nuevo justo después de `despuesDe`, igual que él (para mover lo que cambie). */
export function anadirPaso(p: Pizarra, despuesDe: number): { receta: Receta; indice: number } {
  const indice = Math.min(Math.max(despuesDe, 0), p.pasos.length - 1) + 1;
  const nuevo = crearPaso(DURACION_PASO_S);
  return {
    indice,
    receta: (borrador) => {
      borrador.pasos.splice(indice, 0, { ...nuevo, posiciones: {} });
    },
  };
}

/** Borra un paso con sus movimientos y sus flechas y textos propios. Siempre queda al menos uno. */
export const borrarPaso =
  (indice: number): Receta =>
  (p) => {
    if (p.pasos.length <= 1 || indice < 0 || indice >= p.pasos.length) return;
    const id = p.pasos[indice]!.id;
    if (indice === 0) {
      // El siguiente paso pasa a ser la colocación base.
      for (const [eid, o] of Object.entries(p.pasos[1]!.posiciones)) {
        const e = p.elementos.find((x) => x.id === eid);
        if (!e) continue;
        e.x = o.x;
        e.y = o.y;
        if (o.rotacion !== undefined) e.rotacion = o.rotacion;
      }
      p.pasos[1]!.posiciones = {};
    }
    p.pasos.splice(indice, 1);
    if (p.flechas.some((f) => f.paso === id)) p.flechas = p.flechas.filter((f) => f.paso !== id);
    if (p.textos.some((t) => t.paso === id)) p.textos = p.textos.filter((t) => t.paso !== id);
    if (p.zonas.some((z) => z.paso === id)) p.zonas = p.zonas.filter((z) => z.paso !== id);
    if (p.dibujos.some((x) => x.paso === id)) p.dibujos = p.dibujos.filter((x) => x.paso !== id);
  };

export const cambiarDuracionPaso =
  (indice: number, segundos: number): Receta =>
  (p) => {
    const paso = p.pasos[indice];
    if (paso) paso.duracion = Math.min(10, Math.max(0.2, segundos));
  };

/** ¿Se ve este objeto (flecha o texto) en el paso dado? */
export function visibleEnPaso(o: { paso?: string }, p: Pizarra, indice: number): boolean {
  return o.paso === undefined || o.paso === p.pasos[indice]?.id;
}

/** Enciende o apaga una capa táctica del ejercicio (se deshace como cualquier cambio). */
export const alternarCapa =
  (capa: NombreCapa): Receta =>
  (p) => {
    const nuevas: Record<string, boolean> = { ...p.capas };
    if (nuevas[capa]) delete nuevas[capa];
    else nuevas[capa] = true;
    if (Object.keys(nuevas).length) p.capas = nuevas;
    else delete p.capas;
  };
