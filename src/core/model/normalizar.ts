import type { Vec2 } from "../geometry/vec";
import { ELEMENTOS } from "./elementos";
import {
  CAMPOS,
  SCHEMA_VERSION,
  crearCampo,
  type Elemento,
  type Flecha,
  type Pizarra,
  type Texto,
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

const TIPOS_FLECHA: readonly TipoFlecha[] = ["pase", "desmarque", "conduccion", "linea"];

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
  };
}

function lista<T>(v: unknown, f: (x: unknown) => T | null): T[] {
  return Array.isArray(v) ? v.map(f).filter((x): x is T => x !== null) : [];
}

export function normalizarPizarra(datos: unknown): Pizarra | null {
  if (!esObj(datos) || typeof datos.id !== "string") return null;
  if (num(datos.schemaVersion, 0) !== SCHEMA_VERSION) return null;
  const c = esObj(datos.campo) ? datos.campo : {};
  const tipo = (c.tipo as TipoCampo) in CAMPOS ? (c.tipo as TipoCampo) : "f11";
  const campo = crearCampo(tipo, { largo: num(c.largo, 40), ancho: num(c.ancho, 30) });
  return {
    schemaVersion: SCHEMA_VERSION,
    id: datos.id,
    nombre: str(datos.nombre, "Pizarra").slice(0, 80),
    campo,
    vista: datos.vista === "medio" ? "medio" : "completo",
    orientacion:
      datos.orientacion === "horizontal" || datos.orientacion === "vertical"
        ? datos.orientacion
        : "auto",
    elementos: lista(datos.elementos, elemento),
    flechas: lista(datos.flechas, flecha),
    textos: lista(datos.textos, texto),
  };
}
