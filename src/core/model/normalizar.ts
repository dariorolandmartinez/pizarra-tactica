import type { Vec2 } from "../geometry/vec";
import { CAPAS, type CapasActivas } from "../tacticas/capas";
import { ELEMENTOS } from "./elementos";
import {
  CAMPOS,
  DURACION_PASO_S,
  SCHEMA_VERSION,
  crearCampo,
  crearPaso,
  type Elemento,
  type Flecha,
  type Paso,
  type Pizarra,
  type PosicionPaso,
  type Texto,
  type Zona,
  type DibujoLibre,
  type TipoCampo,
  type TipoElemento,
  type TipoFlecha,
} from "./pizarra";

/**
 * Valida y limpia una pizarra leída de almacenamiento o de un archivo. Descarta lo que no
 * entienda en vez de romper la app. Devuelve null si no es una pizarra.
 */
type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, def: number) => (typeof v === "number" && Number.isFinite(v) ? v : def);
const str = (v: unknown, def: string) => (typeof v === "string" ? v : def);
const COLOR = /^#[0-9a-f]{6}$/i;
const color = (v: unknown, def: string) => (typeof v === "string" && COLOR.test(v) ? v : def);

function vec(v: unknown): Vec2 | null {
  if (!esObj(v)) return null;
  const x = num(v.x, NaN);
  const y = num(v.y, NaN);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

const TIPOS_FLECHA: readonly TipoFlecha[] = [
  "pase",
  "desmarque",
  "conduccion",
  "linea",
  "lineaDiscontinua",
];
const PUNTAS = ["final", "ambas", "ninguna"] as const;

function elemento(v: unknown): Elemento | null {
  if (!esObj(v) || typeof v.id !== "string") return null;
  const tipo = v.tipo as TipoElemento;
  if (!(tipo in ELEMENTOS)) return null;
  const pos = vec(v);
  if (!pos) return null;
  const e: Elemento = {
    id: v.id,
    tipo,
    x: pos.x,
    y: pos.y,
    rotacion: num(v.rotacion, 0),
    escala: Math.min(5, Math.max(0.2, num(v.escala, 1))),
    color: color(v.color, ELEMENTOS[tipo].color),
  };
  return {
    ...e,
    ...(typeof v.dorsal === "string" ? { dorsal: v.dorsal.slice(0, 3) } : {}),
    ...(typeof v.nombre === "string" ? { nombre: v.nombre.slice(0, 24) } : {}),
    ...(v.perfil === true ? { perfil: true } : {}),
  };
}

function flecha(v: unknown): Flecha | null {
  if (!esObj(v) || typeof v.id !== "string") return null;
  const tipo = v.tipo as TipoFlecha;
  if (!TIPOS_FLECHA.includes(tipo)) return null;
  const desde = vec(v.desde);
  const hasta = vec(v.hasta);
  if (!desde || !hasta) return null;
  const control = vec(v.control);
  return {
    id: v.id,
    tipo,
    desde,
    hasta,
    ...(control ? { control } : {}),
    color: color(v.color, "#ffffff"),
    ...(PUNTAS.includes(v.puntas as (typeof PUNTAS)[number])
      ? { puntas: v.puntas as (typeof PUNTAS)[number] }
      : {}),
    ...(typeof v.paso === "string" ? { paso: v.paso } : {}),
    ...(typeof v.desdeId === "string" ? { desdeId: v.desdeId } : {}),
    ...(typeof v.hastaId === "string" ? { hastaId: v.hastaId } : {}),
  };
}

function texto(v: unknown): Texto | null {
  if (!esObj(v) || typeof v.id !== "string" || typeof v.texto !== "string") return null;
  const pos = vec(v);
  if (!pos) return null;
  return {
    id: v.id,
    x: pos.x,
    y: pos.y,
    texto: v.texto.slice(0, 200),
    rotacion: num(v.rotacion, 0),
    escala: Math.min(5, Math.max(0.2, num(v.escala, 1))),
    color: color(v.color, "#ffffff"),
    ...(typeof v.paso === "string" ? { paso: v.paso } : {}),
  };
}

function zona(v: unknown): Zona | null {
  if (!esObj(v) || typeof v.id !== "string") return null;
  const pos = vec(v);
  if (!pos) return null;
  const medida = (x: unknown) => Math.min(200, Math.max(0.5, num(x, 10)));
  return {
    id: v.id,
    forma: v.forma === "elipse" ? "elipse" : "rect",
    x: pos.x,
    y: pos.y,
    ancho: medida(v.ancho),
    alto: medida(v.alto),
    rotacion: num(v.rotacion, 0),
    color: color(v.color, "#ffffff"),
    discontinua: v.discontinua !== false,
    relleno: v.relleno !== false,
    ...(typeof v.paso === "string" ? { paso: v.paso } : {}),
  };
}

function dibujo(v: unknown): DibujoLibre | null {
  if (!esObj(v) || typeof v.id !== "string" || !Array.isArray(v.puntos)) return null;
  const puntos = v.puntos
    .map(vec)
    .filter((p): p is Vec2 => p !== null)
    .slice(0, 2000);
  if (puntos.length < 2) return null;
  return {
    id: v.id,
    puntos,
    color: color(v.color, "#ffffff"),
    grosor: Math.min(4, Math.max(0.3, num(v.grosor, 1))),
    ...(typeof v.paso === "string" ? { paso: v.paso } : {}),
  };
}

function paso(v: unknown, ids: ReadonlySet<string>): Paso | null {
  if (!esObj(v) || typeof v.id !== "string") return null;
  const posiciones: Record<string, PosicionPaso> = {};
  if (esObj(v.posiciones)) {
    for (const [id, p] of Object.entries(v.posiciones)) {
      const pos = vec(p);
      if (!pos || !ids.has(id)) continue;
      const rot = esObj(p) ? num(p.rotacion, NaN) : NaN;
      let o: PosicionPaso = Number.isFinite(rot) ? { ...pos, rotacion: rot } : pos;
      // Carrera (Fase E): curva, retardo y duración propios. Sin ellos, se mueve como siempre.
      if (esObj(p)) {
        const curva = vec(p.curva);
        if (curva && Math.abs(curva.x) <= 500 && Math.abs(curva.y) <= 500 && (curva.x || curva.y))
          o = { ...o, curva };
        const retardo = num(p.retardo, NaN);
        if (Number.isFinite(retardo) && retardo > 0) o = { ...o, retardo: Math.min(10, retardo) };
        const dur = num(p.duracion, NaN);
        if (Number.isFinite(dur) && dur > 0)
          o = { ...o, duracion: Math.min(10, Math.max(0.1, dur)) };
      }
      posiciones[id] = o;
    }
  }
  const duracion = Math.min(10, Math.max(0.2, num(v.duracion, DURACION_PASO_S)));
  return { id: v.id, duracion, posiciones };
}

function lista<T>(v: unknown, f: (x: unknown) => T | null): T[] {
  return Array.isArray(v) ? v.map(f).filter((x): x is T => x !== null) : [];
}

/** Versiones de documento que se saben leer (las antiguas se migran al vuelo). */
const VERSIONES = [1, SCHEMA_VERSION];

export function normalizarPizarra(datos: unknown): Pizarra | null {
  if (!esObj(datos) || typeof datos.id !== "string") return null;
  if (!VERSIONES.includes(num(datos.schemaVersion, 0))) return null;
  const c = esObj(datos.campo) ? datos.campo : {};
  // «cesped» (césped liso) existió unas horas: ahora es el espacio libre.
  const tipo =
    c.tipo === "cesped" ? "libre" : (c.tipo as TipoCampo) in CAMPOS ? (c.tipo as TipoCampo) : "f11";
  const campo = crearCampo(tipo, { largo: num(c.largo, 40), ancho: num(c.ancho, 30) });
  const elementos = lista(datos.elementos, elemento);
  const ids = new Set(elementos.map((e) => e.id));
  // v1 no tenía pasos: se crea el paso inicial.
  const pasos = Array.isArray(datos.pasos)
    ? datos.pasos.map((p) => paso(p, ids)).filter((p): p is Paso => p !== null)
    : [];
  if (pasos.length === 0) pasos.push(crearPaso());
  // El primer paso es la colocación base: no guarda posiciones propias.
  pasos[0] = { ...pasos[0]!, posiciones: {} };
  const idsPasos = new Set(pasos.map((p) => p.id));
  const delPaso = <T extends { paso?: string }>(o: T): T => {
    if (o.paso === undefined || idsPasos.has(o.paso)) return o;
    const { paso: _, ...resto } = o;
    void _;
    return resto as T;
  };
  return {
    schemaVersion: SCHEMA_VERSION,
    id: datos.id,
    nombre: str(datos.nombre, "Sin título").slice(0, 80),
    tipo: datos.tipo === "tactica" ? "tactica" : "entrenamiento",
    descripcion: str(datos.descripcion, "").slice(0, 2000),
    campo,
    vista: datos.vista === "medio" ? "medio" : "completo",
    orientacion:
      datos.orientacion === "horizontal" || datos.orientacion === "vertical"
        ? datos.orientacion
        : "auto",
    elementos,
    flechas: lista(datos.flechas, flecha).map(delPaso),
    textos: lista(datos.textos, texto).map(delPaso),
    zonas: lista(datos.zonas, zona).map(delPaso),
    dibujos: lista(datos.dibujos, dibujo).map(delPaso),
    pasos,
    ...capasDe(datos.capas),
  };
}

/** Capas tácticas encendidas (solo las que existen y están a true). */
function capasDe(v: unknown): { capas?: CapasActivas } {
  if (!esObj(v)) return {};
  const capas: Record<string, boolean> = {};
  for (const { id } of CAPAS) if (v[id] === true) capas[id] = true;
  return Object.keys(capas).length ? { capas: capas as CapasActivas } : {};
}
