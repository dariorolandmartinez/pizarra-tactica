import { crearPizarraVacia } from "@/core/model/pizarra";
import { usePizarra } from "@/store/pizarra";
import { cargarUltimaPizarra, guardarPizarra, pedirAlmacenamientoPersistente } from "./db";

const ESPERA_MS = 600;

/**
 * Carga la última pizarra al arrancar y guarda cada cambio (con un pequeño retardo, y al
 * ocultar la página). Devuelve una función que lo detiene.
 */
export function iniciarAutoguardado(): () => void {
  let temporizador: ReturnType<typeof setTimeout> | null = null;
  let activo = true;

  const guardarAhora = async () => {
    if (temporizador) clearTimeout(temporizador);
    temporizador = null;
    const { doc, guardado, fijarGuardado } = usePizarra.getState();
    if (guardado !== "pendiente") return;
    try {
      await guardarPizarra(doc);
      // Solo marcar guardado si no ha habido cambios mientras se guardaba.
      if (usePizarra.getState().doc === doc) fijarGuardado("guardado");
    } catch {
      fijarGuardado("error");
    }
  };

  const desuscribir = usePizarra.subscribe((s, previo) => {
    if (!activo || !s.cargada || s.doc === previo.doc) return;
    if (temporizador) clearTimeout(temporizador);
    temporizador = setTimeout(() => void guardarAhora(), ESPERA_MS);
  });

  const alOcultar = () => {
    if (document.visibilityState === "hidden") void guardarAhora();
  };
  document.addEventListener("visibilitychange", alOcultar);
  window.addEventListener("pagehide", alOcultar);

  void (async () => {
    let doc = null;
    try {
      doc = await cargarUltimaPizarra();
    } catch {
      usePizarra.getState().fijarGuardado("error");
    }
    if (!activo) return;
    usePizarra.getState().cargar(doc ?? crearPizarraVacia());
    void pedirAlmacenamientoPersistente();
  })();

  return () => {
    activo = false;
    void guardarAhora();
    desuscribir();
    document.removeEventListener("visibilitychange", alOcultar);
    window.removeEventListener("pagehide", alOcultar);
  };
}
