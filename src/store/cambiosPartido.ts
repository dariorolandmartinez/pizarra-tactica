import { create } from "zustand";

/**
 * Sube cada vez que se guardan clips o análisis de un partido, para que las listas que se ven
 * en la misma pestaña (clips del partido, análisis guardados) se recarguen.
 */
export const useCambiosPartido = create<{ version: number; avisar: () => void }>((set) => ({
  version: 0,
  avisar: () => set((s) => ({ version: s.version + 1 })),
}));
