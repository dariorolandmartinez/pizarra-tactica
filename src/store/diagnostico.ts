import { create } from "zustand";
import type { ResumenArrastre, ResumenExportacion } from "@/diagnostico/informe";
import type { InfoNavegador } from "@/diagnostico/navegador";
import type { PruebaH264 } from "@/export/configuracion";

interface EstadoDiagnostico {
  navegador: InfoNavegador | null;
  ultimoPuntero: string | null;
  lapizDetectado: boolean;
  fpsAhora: number | null;
  ultimoArrastre: ResumenArrastre | null;
  webcodecs: boolean;
  mediaRecorder: boolean;
  pruebasH264: PruebaH264[] | null;
  tiposMediaRecorder: { tipo: string; soportado: boolean }[];
  exportaciones: ResumenExportacion[];
  forzarPlanB: boolean;

  fijarCapacidades: (c: {
    navegador: InfoNavegador;
    webcodecs: boolean;
    mediaRecorder: boolean;
    tiposMediaRecorder: { tipo: string; soportado: boolean }[];
  }) => void;
  fijarPruebasH264: (p: PruebaH264[]) => void;
  registrarPuntero: (tipo: string) => void;
  fijarFpsAhora: (fps: number | null) => void;
  registrarArrastre: (r: ResumenArrastre) => void;
  registrarExportacion: (e: ResumenExportacion) => void;
  alternarPlanB: () => void;
}

export const useDiagnostico = create<EstadoDiagnostico>()((set) => ({
  navegador: null,
  ultimoPuntero: null,
  lapizDetectado: false,
  fpsAhora: null,
  ultimoArrastre: null,
  webcodecs: false,
  mediaRecorder: false,
  pruebasH264: null,
  tiposMediaRecorder: [],
  exportaciones: [],
  forzarPlanB: false,

  fijarCapacidades: (c) => set(c),
  fijarPruebasH264: (pruebasH264) => set({ pruebasH264 }),
  registrarPuntero: (tipo) =>
    set((s) => ({ ultimoPuntero: tipo, lapizDetectado: s.lapizDetectado || tipo === "pen" })),
  fijarFpsAhora: (fpsAhora) => set({ fpsAhora }),
  registrarArrastre: (ultimoArrastre) => set({ ultimoArrastre, fpsAhora: null }),
  registrarExportacion: (e) => set((s) => ({ exportaciones: [...s.exportaciones, e] })),
  alternarPlanB: () => set((s) => ({ forzarPlanB: !s.forzarPlanB })),
}));
