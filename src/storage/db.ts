import Dexie, { type EntityTable } from "dexie";
import { normalizarPizarra } from "@/core/model/normalizar";
import type { Pizarra } from "@/core/model/pizarra";

interface RegistroPizarra {
  id: string;
  modificada: number;
  datos: Pizarra;
}

interface Ajuste {
  clave: string;
  valor: unknown;
}

class BaseDatos extends Dexie {
  pizarras!: EntityTable<RegistroPizarra, "id">;
  ajustes!: EntityTable<Ajuste, "clave">;

  constructor() {
    super("pizarra-tactica");
    // Versión 1 del esquema. Cada cambio de esquema añade una versión con su migración.
    this.version(1).stores({ pizarras: "id, modificada", ajustes: "clave" });
  }
}

let instancia: BaseDatos | null = null;
function baseDatos(): BaseDatos {
  instancia ??= new BaseDatos();
  return instancia;
}

/** La pizarra modificada más recientemente, o null si no hay ninguna válida. */
export async function cargarUltimaPizarra(): Promise<Pizarra | null> {
  const reg = await baseDatos().pizarras.orderBy("modificada").last();
  return reg ? normalizarPizarra(reg.datos) : null;
}

export async function guardarPizarra(p: Pizarra): Promise<void> {
  await baseDatos().pizarras.put({ id: p.id, modificada: Date.now(), datos: p });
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
