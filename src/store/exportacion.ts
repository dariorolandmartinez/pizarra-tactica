import { create } from "zustand";
import { mantenerPantallaEncendida, nombreArchivo, descargar } from "@/export/guardar";
import { esCancelacion, mensajeDeError, type ResultadoExportacion } from "@/export/tipos";
import type { Resolucion } from "@/export/configuracion";
import type { PintorDeFotograma } from "@/render/pintorEscena";
import { useDiagnostico } from "./diagnostico";

export type FaseExportacion =
  | { readonly tipo: "inactiva" }
  | { readonly tipo: "exportando"; readonly progreso: number; readonly duracionS: number }
  | {
      readonly tipo: "lista";
      readonly resultado: ResultadoExportacion;
      readonly archivo: File;
      /** URL blob para la vista previa; se libera al cerrar el diálogo. */
      readonly url: string;
    }
  | { readonly tipo: "error"; readonly mensaje: string };

interface EstadoExportacion {
  fase: FaseExportacion;
  exportar: (
    pintar: PintorDeFotograma,
    opciones: {
      duracionS: number;
      fps: number;
      resoluciones?: readonly Resolucion[];
      prefijo?: string;
    },
  ) => Promise<void>;
  cancelar: () => void;
  cerrar: () => void;
}

let controlador: AbortController | null = null;

export const useExportacion = create<EstadoExportacion>()((set, get) => ({
  fase: { tipo: "inactiva" },

  exportar: async (pintar, { duracionS, fps, resoluciones, prefijo }) => {
    if (get().fase.tipo === "exportando") return;
    controlador = new AbortController();
    set({ fase: { tipo: "exportando", progreso: 0, duracionS } });
    const liberarPantalla = await mantenerPantallaEncendida();
    const diag = useDiagnostico.getState();
    let ultimo = 0;
    try {
      // Mediabunny solo se descarga cuando hace falta.
      const { exportarVideo } = await import("@/export/exportarVideo");
      const resultado = await exportarVideo({
        duracionS,
        fps,
        pintar,
        signal: controlador.signal,
        forzarPlanB: diag.forzarPlanB,
        // Las pruebas guardadas son de 16:9; con otras resoluciones se prueban de nuevo.
        pruebasH264: resoluciones ? undefined : (diag.pruebasH264 ?? undefined),
        resoluciones,
        alProgresar: (p) => {
          // Limitar renders de React: solo cambios de 1 %.
          if (Math.abs(p - ultimo) >= 0.01 || p === 1) {
            ultimo = p;
            set({ fase: { tipo: "exportando", progreso: p, duracionS } });
          }
        },
      });
      const nombre = nombreArchivo(new Date(), resultado.extension, prefijo);
      const archivo = new File([resultado.blob], nombre, { type: resultado.mime });
      useDiagnostico.getState().registrarExportacion({
        metodo: resultado.metodo,
        descripcionConfig: resultado.descripcionConfig,
        mime: resultado.mime,
        tiempoMs: resultado.tiempoMs,
        bytes: resultado.blob.size,
        fotogramas: resultado.fotogramas,
        duracionS: resultado.duracionS,
        avisos: resultado.avisos,
      });
      set({ fase: { tipo: "lista", resultado, archivo, url: URL.createObjectURL(archivo) } });
      descargar(archivo, nombre);
    } catch (e) {
      set({
        fase: esCancelacion(e)
          ? { tipo: "inactiva" }
          : { tipo: "error", mensaje: mensajeDeError(e) },
      });
    } finally {
      liberarPantalla();
      controlador = null;
    }
  },

  cancelar: () => controlador?.abort(),
  cerrar: () => {
    const { fase } = get();
    if (fase.tipo === "lista") URL.revokeObjectURL(fase.url);
    set({ fase: { tipo: "inactiva" } });
  },
}));
