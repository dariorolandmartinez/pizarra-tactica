import type { Pizarra } from "@/core/model/pizarra";
import { usePizarra } from "@/store/pizarra";
import {
  cargarEjercicio,
  guardarEjercicio,
  guardarMiniatura,
  pedirAlmacenamientoPersistente,
} from "./db";

const ESPERA_MS = 600;

/** Lo que haya pendiente de guardar ahora mismo (el ejercicio abierto). */
const guardadores = new Set<() => Promise<void>>();

/** Guarda ya todo lo pendiente (antes de actualizar la app, por ejemplo). */
/** Para otras pantallas con guardado diferido (sesiones): se guarda antes de actualizar. */
export function registrarGuardador(g: () => Promise<void>): () => void {
  guardadores.add(g);
  return () => {
    guardadores.delete(g);
  };
}

export async function guardarTodoYa(): Promise<void> {
  await Promise.all([...guardadores].map((g) => g()));
}

/**
 * Abre el ejercicio `id` y guarda cada cambio (con un pequeño retardo, y al ocultar la página),
 * junto con su miniatura para la biblioteca. Devuelve una función que lo detiene.
 */
export function iniciarAutoguardado(
  id: string,
  crearMiniatura?: (doc: Pizarra) => Promise<Blob>,
): () => void {
  let temporizador: ReturnType<typeof setTimeout> | null = null;
  let activo = true;

  const guardarAhora = async () => {
    if (temporizador) clearTimeout(temporizador);
    temporizador = null;
    const { doc, guardado, fijarGuardado, cargada } = usePizarra.getState();
    if (!cargada || guardado !== "pendiente" || doc.id !== id) return;
    try {
      await guardarEjercicio(doc);
      if (usePizarra.getState().doc === doc) fijarGuardado("guardado");
      if (crearMiniatura) {
        const mini = await crearMiniatura(doc).catch(() => null);
        if (mini) await guardarMiniatura(doc.id, mini);
      }
    } catch {
      fijarGuardado("error");
    }
  };

  const desuscribir = usePizarra.subscribe((s, previo) => {
    if (!activo || !s.cargada || s.doc === previo.doc || s.guardado !== "pendiente") return;
    if (temporizador) clearTimeout(temporizador);
    temporizador = setTimeout(() => void guardarAhora(), ESPERA_MS);
  });

  guardadores.add(guardarAhora);

  const alOcultar = () => {
    if (document.visibilityState === "hidden") void guardarAhora();
  };
  document.addEventListener("visibilitychange", alOcultar);
  window.addEventListener("pagehide", alOcultar);

  usePizarra.getState().descargar();
  void (async () => {
    try {
      const doc = await cargarEjercicio(id);
      if (!activo) return;
      if (doc) {
        usePizarra.getState().cargar(doc);
        // Miniatura al abrir (los ejercicios migrados o copiados pueden no tenerla).
        if (crearMiniatura) {
          void crearMiniatura(doc)
            .then((mini) => guardarMiniatura(doc.id, mini))
            .catch(() => undefined);
        }
      } else {
        usePizarra.getState().marcarNoEncontrada();
      }
    } catch {
      if (activo) usePizarra.getState().marcarNoEncontrada();
    }
    void pedirAlmacenamientoPersistente();
  })();

  return () => {
    activo = false;
    guardadores.delete(guardarAhora);
    void guardarAhora();
    desuscribir();
    document.removeEventListener("visibilitychange", alOcultar);
    window.removeEventListener("pagehide", alOcultar);
  };
}
