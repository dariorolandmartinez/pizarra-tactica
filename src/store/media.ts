import { create } from "zustand";

export interface MediaAbierta {
  readonly archivo: File;
  readonly url: string;
  readonly tipo: "video" | "imagen";
}

const EXT_VIDEO = /\.(mp4|m4v|mov|webm|mkv|3gp|avi)$/i;

export function tipoDeArchivo(f: Pick<File, "type" | "name">): "video" | "imagen" | null {
  if (f.type.startsWith("video/") || EXT_VIDEO.test(f.name)) return "video";
  if (f.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|heic|avif)$/i.test(f.name))
    return "imagen";
  return null;
}

interface EstadoMedia {
  media: MediaAbierta | null;
  abrir: (archivo: File) => boolean;
  cerrar: () => void;
}

/** Vídeo o imagen abierto para explicar dibujando encima. Solo en memoria: no se guarda. */
export const useMedia = create<EstadoMedia>()((set, get) => ({
  media: null,
  abrir: (archivo) => {
    const tipo = tipoDeArchivo(archivo);
    if (!tipo) return false;
    get().cerrar();
    set({ media: { archivo, url: URL.createObjectURL(archivo), tipo } });
    return true;
  },
  cerrar: () => {
    const m = get().media;
    if (m) URL.revokeObjectURL(m.url);
    set({ media: null });
  },
}));
