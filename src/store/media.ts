import { create } from "zustand";
import type { Clip, Parada } from "@/core/clips/clip";

export interface ClipAbierto {
  readonly id: string;
  readonly nombre: string;
  readonly paradas: readonly Parada[];
}

export interface MediaAbierta {
  readonly archivo: File;
  readonly url: string;
  readonly tipo: "video" | "imagen";
  /** Si es un clip guardado en la app (para guardar los cambios de sus dibujos). */
  readonly clip?: ClipAbierto;
  /** Abrir con el inicio y el fin del clip ya marcados (p. ej. una jugada etiquetada). */
  readonly tramo?: { readonly inicio: number; readonly fin: number };
  /** Partido del que viene (el clip se guarda en su carpeta y en su «pack»). */
  readonly partido?: { readonly partidoId: string; readonly carpeta: string };
  /** Empezar a reproducir al abrir (al pulsar «Ver» en una jugada). */
  readonly reproducir?: boolean;
  /** Marcar el vídeo entero como tramo (el clip ya recortado de una jugada). */
  readonly entero?: boolean;
}

export interface OpcionesAbrir {
  readonly reproducir?: boolean;
  readonly entero?: boolean;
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
  abrir: (
    archivo: File,
    tramo?: { inicio: number; fin: number },
    partido?: { partidoId: string; carpeta: string },
    opciones?: OpcionesAbrir,
  ) => boolean;
  abrirClip: (clip: Clip, video: Blob) => void;
  cerrar: () => void;
}

/** Vídeo, imagen o clip abierto en el visor a pantalla completa. */
export const useMedia = create<EstadoMedia>()((set, get) => ({
  media: null,
  abrir: (archivo, tramo, partido, opciones) => {
    const tipo = tipoDeArchivo(archivo);
    if (!tipo) return false;
    get().cerrar();
    set({
      media: {
        archivo,
        url: URL.createObjectURL(archivo),
        tipo,
        ...(tramo ? { tramo } : {}),
        ...(partido ? { partido } : {}),
        ...(opciones?.reproducir ? { reproducir: true } : {}),
        ...(opciones?.entero ? { entero: true } : {}),
      },
    });
    return true;
  },
  abrirClip: (clip, video) => {
    get().cerrar();
    const archivo = new File([video], `${clip.nombre}.mp4`, { type: video.type || "video/mp4" });
    set({
      media: {
        archivo,
        url: URL.createObjectURL(archivo),
        tipo: "video",
        clip: { id: clip.id, nombre: clip.nombre, paradas: clip.paradas },
      },
    });
  },
  cerrar: () => {
    const m = get().media;
    if (m) URL.revokeObjectURL(m.url);
    set({ media: null });
  },
}));
