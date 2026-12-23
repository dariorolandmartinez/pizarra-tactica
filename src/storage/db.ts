import Dexie, { type EntityTable } from "dexie";
import { normalizarPizarra } from "@/core/model/normalizar";
import type { Carpeta, Clip } from "@/core/clips/clip";
import type { AnalisisGuardado } from "@/core/analista/guardado";
import type { Evento, Partido } from "@/core/partidos/partido";
import type { VisionParte } from "@/core/vision/interpretar";
import type { Campo, Pizarra, TipoEjercicio } from "@/core/model/pizarra";
import type { Plantilla } from "@/core/model/plantillas";
import type { Sesion } from "@/core/sesiones/sesion";
import { nuevoId } from "@/core/util/id";

interface RegistroPizarra {
  id: string;
  modificada: number;
  creada: number;
  tipo: TipoEjercicio;
  datos: Pizarra;
}

interface Miniatura {
  id: string;
  imagen: Blob;
}

interface Ajuste {
  clave: string;
  valor: unknown;
}

/**
 * Vídeo recortado de una jugada (id = id de la jugada): la IA lo recorta al analizar para que
 * «Ver» funcione sin el vídeo del partido, que no se guarda.
 */
export interface VideoJugada {
  id: string;
  partidoId: string;
  video: Blob;
  miniatura: Blob | null;
}

/** Vídeo y miniatura de un clip, aparte de sus datos para que la lista cargue rápido. */
export interface ArchivoClip {
  id: string;
  datos: Blob;
}

class BaseDatos extends Dexie {
  pizarras!: EntityTable<RegistroPizarra, "id">;
  miniaturas!: EntityTable<Miniatura, "id">;
  ajustes!: EntityTable<Ajuste, "clave">;
  carpetas!: EntityTable<Carpeta, "id">;
  clips!: EntityTable<Clip, "id">;
  videosClip!: EntityTable<ArchivoClip, "id">;
  miniaturasClip!: EntityTable<ArchivoClip, "id">;
  partidos!: EntityTable<Partido, "id">;
  eventos!: EntityTable<Evento, "id">;
  analisis!: EntityTable<AnalisisGuardado, "id">;
  videosJugada!: EntityTable<VideoJugada, "id">;
  vision!: EntityTable<VisionParte, "id">;
  plantillas!: EntityTable<Plantilla, "id">;
  sesiones!: EntityTable<Sesion, "id">;

  constructor() {
    super("pizarra-tactica");
    this.version(1).stores({ pizarras: "id, modificada", ajustes: "clave" });
    // v2: biblioteca de ejercicios (tipo, miniaturas) y documentos con pasos.
    this.version(2)
      .stores({ pizarras: "id, modificada, tipo", miniaturas: "id", ajustes: "clave" })
      .upgrade(async (tx) => {
        await tx
          .table("pizarras")
          .toCollection()
          .modify((reg: RegistroPizarra) => {
            const doc = normalizarPizarra(reg.datos);
            if (!doc) return;
            reg.datos = doc;
            reg.tipo = doc.tipo;
            reg.creada = reg.creada ?? reg.modificada;
          });
      });
    // v3: clips de vídeo guardados en la app, en carpetas.
    this.version(3).stores({
      pizarras: "id, modificada, tipo",
      miniaturas: "id",
      ajustes: "clave",
      carpetas: "id, creada",
      clips: "id, carpetaId, creado",
      videosClip: "id",
      miniaturasClip: "id",
    });
    // v4: partidos y jugadas etiquetadas con la botonera.
    this.version(4).stores({
      pizarras: "id, modificada, tipo",
      miniaturas: "id",
      ajustes: "clave",
      carpetas: "id, creada",
      clips: "id, carpetaId, creado",
      videosClip: "id",
      miniaturasClip: "id",
      partidos: "id, fecha",
      eventos: "id, partidoId",
    });
    // v5: análisis guardados del Analista IA y clips enlazados a su partido.
    this.version(5).stores({
      pizarras: "id, modificada, tipo",
      miniaturas: "id",
      ajustes: "clave",
      carpetas: "id, creada",
      clips: "id, carpetaId, creado, partidoId",
      videosClip: "id",
      miniaturasClip: "id",
      partidos: "id, fecha",
      eventos: "id, partidoId",
      analisis: "id, partidoId, creado",
    });
    // v6: vídeos recortados de cada jugada (los recorta la IA al analizar).
    this.version(6).stores({
      pizarras: "id, modificada, tipo",
      miniaturas: "id",
      ajustes: "clave",
      carpetas: "id, creada",
      clips: "id, carpetaId, creado, partidoId",
      videosClip: "id",
      miniaturasClip: "id",
      partidos: "id, fecha",
      eventos: "id, partidoId",
      analisis: "id, partidoId, creado",
      videosJugada: "id, partidoId",
    });
    // v7: lo que la IA vio en el vídeo de cada parte (para reinterpretar al instante).
    this.version(7).stores({
      pizarras: "id, modificada, tipo",
      miniaturas: "id",
      ajustes: "clave",
      carpetas: "id, creada",
      clips: "id, carpetaId, creado, partidoId",
      videosClip: "id",
      miniaturasClip: "id",
      partidos: "id, fecha",
      eventos: "id, partidoId",
      analisis: "id, partidoId, creado",
      videosJugada: "id, partidoId",
      vision: "id, partidoId",
    });
    // v8: plantillas (sistemas y jugadas para reutilizar). Solo se añade una tabla.
    this.version(8).stores({
      pizarras: "id, modificada, tipo",
      miniaturas: "id",
      ajustes: "clave",
      carpetas: "id, creada",
      clips: "id, carpetaId, creado, partidoId",
      videosClip: "id",
      miniaturasClip: "id",
      partidos: "id, fecha",
      eventos: "id, partidoId",
      analisis: "id, partidoId, creado",
      videosJugada: "id, partidoId",
      vision: "id, partidoId",
      plantillas: "id, tipo, actualizado",
    });
    // v9: sesiones de entrenamiento. Solo se añade una tabla.
    this.version(9).stores({
      pizarras: "id, modificada, tipo",
      miniaturas: "id",
      ajustes: "clave",
      carpetas: "id, creada",
      clips: "id, carpetaId, creado, partidoId",
      videosClip: "id",
      miniaturasClip: "id",
      partidos: "id, fecha",
      eventos: "id, partidoId",
      analisis: "id, partidoId, creado",
      videosJugada: "id, partidoId",
      vision: "id, partidoId",
      plantillas: "id, tipo, actualizado",
      sesiones: "id, fecha, actualizado",
    });
  }
}

export const CLAVE_BORRADOS = "sinc-borrados";

/** Apunta que se ha borrado algo, para que tampoco aparezca en los otros dispositivos. */
export async function anotarBorrado(tabla: string, ...ids: string[]): Promise<void> {
  if (!ids.length) return;
  const b = bd();
  const r = await b.ajustes.get(CLAVE_BORRADOS);
  const quitar = new Set(ids);
  const lista = ((r?.valor ?? []) as { tabla: string; id: string; t: number }[]).filter(
    (x) => !(x.tabla === tabla && quitar.has(x.id)),
  );
  const t = Date.now();
  await b.ajustes.put({
    clave: CLAVE_BORRADOS,
    valor: [...lista, ...ids.map((id) => ({ tabla, id, t }))],
  });
}

/** Mientras se aplican datos sincronizados no se tocan sus fechas de cambio. */
let sincronizando = false;
export function marcarSincronizando(si: boolean): void {
  sincronizando = si;
}

/** Cada registro guarda cuándo se cambió por última vez (para sincronizar entre dispositivos). */
/** Ajustes que viajan entre dispositivos (la memoria de la IA y lo revisado). */
export const AJUSTES_SINCRONIZADOS = /^(memoria-|descartadas-)/;
const seSincroniza = (clave: unknown) =>
  typeof clave === "string" && (AJUSTES_SINCRONIZADOS.test(clave) || clave === CLAVE_BORRADOS);

/** Hora del último cambio hecho aquí que viaja con la cuenta (para avisar de «Cambios sin subir»). */
const CLAVE_ULTIMO_CAMBIO = "sinc-ultimo-cambio";
export const EVENTO_CAMBIO_LOCAL = "pizarra-cambio-local";

export function anotarCambioLocal(): void {
  try {
    localStorage.setItem(CLAVE_ULTIMO_CAMBIO, String(Date.now()));
    window.dispatchEvent(new Event(EVENTO_CAMBIO_LOCAL));
  } catch {
    // Sin localStorage (pruebas): no pasa nada.
  }
}

export function ultimoCambioLocal(): number {
  try {
    return Number(localStorage.getItem(CLAVE_ULTIMO_CAMBIO) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function sellarCambios(b: BaseDatos): void {
  for (const tabla of [
    b.partidos,
    b.eventos,
    b.analisis,
    b.carpetas,
    b.clips,
    b.plantillas,
    b.sesiones,
  ]) {
    tabla.hook("creating", (_clave, obj) => {
      if (sincronizando) return;
      (obj as { actualizado?: number }).actualizado = Date.now();
      anotarCambioLocal();
    });
    tabla.hook("updating", () => {
      if (sincronizando) return undefined;
      anotarCambioLocal();
      return { actualizado: Date.now() };
    });
    tabla.hook("deleting", () => {
      if (!sincronizando) anotarCambioLocal();
    });
  }
  // Ajustes: se sellan todos, pero solo cuentan como cambio los que viajan con la cuenta.
  b.ajustes.hook("creating", (_clave, obj) => {
    if (sincronizando) return;
    (obj as { actualizado?: number }).actualizado = Date.now();
    if (seSincroniza((obj as { clave?: unknown }).clave)) anotarCambioLocal();
  });
  b.ajustes.hook("updating", (_cambios, clave) => {
    if (sincronizando) return undefined;
    if (seSincroniza(clave)) anotarCambioLocal();
    return { actualizado: Date.now() };
  });
  b.ajustes.hook("deleting", (clave) => {
    if (!sincronizando && seSincroniza(clave)) anotarCambioLocal();
  });
  // Ejercicios (la fecha la pone el propio guardado). Las miniaturas no: se rehacen al abrir.
  b.pizarras.hook("creating", () => {
    if (!sincronizando) anotarCambioLocal();
  });
  b.pizarras.hook("updating", () => {
    if (!sincronizando) anotarCambioLocal();
    return undefined;
  });
  b.pizarras.hook("deleting", () => {
    if (!sincronizando) anotarCambioLocal();
  });
}

let instancia: BaseDatos | null = null;
export function bd(): BaseDatos {
  if (!instancia) {
    instancia = new BaseDatos();
    sellarCambios(instancia);
  }
  return instancia;
}

export interface ResumenEjercicio {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: TipoEjercicio;
  readonly descripcion: string;
  readonly campo: Campo;
  readonly pasos: number;
  readonly elementos: number;
  readonly modificada: number;
}

/** Todos los ejercicios, del más reciente al más antiguo. */
export async function listarEjercicios(): Promise<ResumenEjercicio[]> {
  const regs = await bd().pizarras.orderBy("modificada").reverse().toArray();
  const out: ResumenEjercicio[] = [];
  for (const r of regs) {
    const d = normalizarPizarra(r.datos);
    if (!d) continue;
    out.push({
      id: d.id,
      nombre: d.nombre,
      tipo: d.tipo,
      descripcion: d.descripcion,
      campo: d.campo,
      pasos: d.pasos.length,
      elementos: d.elementos.length,
      modificada: r.modificada,
    });
  }
  return out;
}

export async function cargarEjercicio(id: string): Promise<Pizarra | null> {
  const r = await bd().pizarras.get(id);
  return r ? normalizarPizarra(r.datos) : null;
}

/** Varios ejercicios enteros, en el mismo orden (null si ya no existe). */
export async function cargarEjercicios(ids: readonly string[]): Promise<(Pizarra | null)[]> {
  const regs = await bd().pizarras.bulkGet([...ids]);
  return regs.map((r) => (r ? normalizarPizarra(r.datos) : null));
}

export async function guardarEjercicio(p: Pizarra): Promise<void> {
  const ahora = Date.now();
  const previo = await bd().pizarras.get(p.id);
  await bd().pizarras.put({
    id: p.id,
    modificada: ahora,
    creada: previo?.creada ?? ahora,
    tipo: p.tipo,
    datos: p,
  });
}

export async function guardarMiniatura(id: string, imagen: Blob): Promise<void> {
  await bd().miniaturas.put({ id, imagen });
}

export async function obtenerMiniaturas(): Promise<Map<string, Blob>> {
  const todas = await bd().miniaturas.toArray();
  return new Map(todas.map((m) => [m.id, m.imagen]));
}

export async function borrarEjercicio(id: string): Promise<void> {
  void anotarBorrado("pizarras", id);
  await bd().transaction("rw", bd().pizarras, bd().miniaturas, async () => {
    await bd().pizarras.delete(id);
    await bd().miniaturas.delete(id);
  });
}

/** Copia un ejercicio con otro id y «(copia)» en el nombre. Devuelve el id nuevo. */
export async function duplicarEjercicio(id: string): Promise<string | null> {
  const original = await cargarEjercicio(id);
  if (!original) return null;
  const copia: Pizarra = { ...original, id: nuevoId(), nombre: `${original.nombre} (copia)` };
  await guardarEjercicio(copia);
  const mini = await bd().miniaturas.get(id);
  if (mini) await guardarMiniatura(copia.id, mini.imagen);
  return copia.id;
}

export async function leerAjuste<T>(clave: string, defecto: T): Promise<T> {
  try {
    const a = await bd().ajustes.get(clave);
    return a ? (a.valor as T) : defecto;
  } catch {
    return defecto;
  }
}

export async function guardarAjuste(clave: string, valor: unknown): Promise<void> {
  await bd().ajustes.put({ clave, valor });
}

/** Pide al navegador que no borre los datos por falta de espacio. */
export async function pedirAlmacenamientoPersistente(): Promise<boolean | null> {
  try {
    if (navigator.storage?.persist) {
      return (await navigator.storage.persisted()) || (await navigator.storage.persist());
    }
  } catch {
    // No disponible: seguimos sin persistencia garantizada.
  }
  return null;
}

/** Si en este dispositivo hay algo guardado (ejercicios, partidos o clips). */
export async function hayDatosGuardados(): Promise<boolean> {
  const b = bd();
  const [e, p, c, t, s] = await Promise.all([
    b.pizarras.count(),
    b.partidos.count(),
    b.clips.count(),
    b.plantillas.count(),
    b.sesiones.count(),
  ]);
  return e + p + c + t + s > 0;
}

/** Guarda un ejercicio que llega de un archivo: siempre nuevo, y sin repetir nombre. */
export async function importarEjercicio(doc: Pizarra): Promise<Pizarra> {
  const nombres = (await bd().pizarras.toArray()).map((r) => r.datos?.nombre ?? "");
  const { nombreSinChocar } = await import("@/core/model/plantillas");
  const nuevo: Pizarra = { ...doc, id: nuevoId(), nombre: nombreSinChocar(doc.nombre, nombres) };
  await guardarEjercicio(nuevo);
  return nuevo;
}
