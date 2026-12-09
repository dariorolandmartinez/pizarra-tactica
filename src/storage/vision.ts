import type { Descartada } from "@/core/vision/entrenar";
import type { EjemploEquipo } from "@/core/vision/equipos";
import type { VisionParte } from "@/core/vision/interpretar";
import type { MemoriaIA } from "@/core/vision/memoria";
import type { AjustesPosesion } from "@/core/vision/posesion";
import { bd } from "./db";

/** Lo que la IA vio en cada parte y lo que Darío le ha enseñado («memoria» de la IA). */

export async function guardarVision(v: VisionParte): Promise<void> {
  await bd().vision.put(v);
}

export async function visionesDe(partidoId: string): Promise<VisionParte[]> {
  const vs = await bd().vision.where("partidoId").equals(partidoId).toArray();
  return vs.sort((a, b) => a.parte - b.parte);
}

const CLAVE_MEMORIA = "memoria-equipos";
type MemoriaEquipos = Record<string, EjemploEquipo[]>;

const claveCamisetas = (propio: string, rival: string) =>
  `${propio.toLowerCase()}|${rival.toLowerCase()}`;

/** Ejemplos aprendidos en otro partido con las mismas camisetas (para no empezar de cero). */
export async function ejemplosRecordados(propio: string, rival: string): Promise<EjemploEquipo[]> {
  const r = await bd().ajustes.get(CLAVE_MEMORIA);
  const m = (r?.valor ?? {}) as MemoriaEquipos;
  return m[claveCamisetas(propio, rival)] ?? [];
}

export async function recordarEjemplos(
  propio: string,
  rival: string,
  ejemplos: readonly EjemploEquipo[],
): Promise<void> {
  const b = bd();
  const r = await b.ajustes.get(CLAVE_MEMORIA);
  const m = { ...((r?.valor ?? {}) as MemoriaEquipos) };
  m[claveCamisetas(propio, rival)] = [...ejemplos];
  await b.ajustes.put({ clave: CLAVE_MEMORIA, valor: m });
}

const claveDescartadas = (partidoId: string) => `descartadas-${partidoId}`;

/** Jugadas de la IA que Darío borró porque estaban mal (sirven para entrenarla). */
export async function descartadasDe(partidoId: string): Promise<Descartada[]> {
  const r = await bd().ajustes.get(claveDescartadas(partidoId));
  return (r?.valor ?? []) as Descartada[];
}

export async function anotarDescartada(partidoId: string, d: Descartada): Promise<void> {
  const previas = await descartadasDe(partidoId);
  await bd().ajustes.put({
    clave: claveDescartadas(partidoId),
    valor: [...previas, { parte: d.parte, t: d.t, tipo: d.tipo }],
  });
}

const CLAVE_AJUSTES = "memoria-ajustes";

/** Ajustes que la IA aprendió de las revisiones (se usan en todos los partidos). */
export async function ajustesAprendidos(): Promise<AjustesPosesion | null> {
  const r = await bd().ajustes.get(CLAVE_AJUSTES);
  return (r?.valor as AjustesPosesion | undefined) ?? null;
}

export async function guardarAjustesAprendidos(a: AjustesPosesion): Promise<void> {
  await bd().ajustes.put({ clave: CLAVE_AJUSTES, valor: a });
}

/** Toda la memoria de la IA (para guardarla en un archivo). */
export async function memoriaActual(ahora: number): Promise<MemoriaIA> {
  const [e, a] = await Promise.all([bd().ajustes.get(CLAVE_MEMORIA), ajustesAprendidos()]);
  return {
    tipo: "memoria-ia-pizarra",
    version: 1,
    creada: ahora,
    equipos: (e?.valor ?? {}) as MemoriaEquipos,
    ajustes: a,
  };
}

/** Carga la memoria de un archivo (se une con la que ya hay). */
export async function cargarMemoria(m: MemoriaIA): Promise<void> {
  const b = bd();
  await b.ajustes.put({ clave: CLAVE_MEMORIA, valor: m.equipos });
  if (m.ajustes) await b.ajustes.put({ clave: CLAVE_AJUSTES, valor: m.ajustes });
}
