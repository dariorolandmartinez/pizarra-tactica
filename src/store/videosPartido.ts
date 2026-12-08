import { create } from "zustand";
import type { Parte } from "@/core/partidos/partido";

export interface VideoParte {
  readonly archivo: File;
  readonly url: string;
}

/**
 * Vídeos de las partes del partido abierto. Solo en memoria (un partido entero pesa mucho):
 * al volver a abrir el partido otro día se eligen otra vez de la galería o de los archivos.
 */
interface EstadoVideos {
  partidoId: string | null;
  videos: Partial<Record<Parte, VideoParte>>;
  fijar: (partidoId: string, parte: Parte, archivo: File) => void;
}

export const useVideosPartido = create<EstadoVideos>()((set, get) => ({
  partidoId: null,
  videos: {},
  fijar: (partidoId, parte, archivo) => {
    const s = get();
    const actuales = s.partidoId === partidoId ? s.videos : {};
    if (s.partidoId !== partidoId) {
      Object.values(s.videos).forEach((v) => v && URL.revokeObjectURL(v.url));
    }
    const previo = actuales[parte];
    if (previo) URL.revokeObjectURL(previo.url);
    set({
      partidoId,
      videos: { ...actuales, [parte]: { archivo, url: URL.createObjectURL(archivo) } },
    });
  },
}));

export function videoDeParte(partidoId: string, parte: Parte): VideoParte | undefined {
  const s = useVideosPartido.getState();
  return s.partidoId === partidoId ? s.videos[parte] : undefined;
}
