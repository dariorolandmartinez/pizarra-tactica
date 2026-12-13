import { create } from "zustand";
import type { Parte } from "@/core/partidos/partido";
import { duracionTotal, tramoEnTrozo, trozoEn } from "@/core/partidos/trozos";

/** Uno de los vídeos de una parte (la cámara puede cortar la parte en varios archivos). */
export interface TrozoVideo {
  readonly archivo: File;
  readonly url: string;
  /** Segundos; 0 si no se pudo leer. */
  readonly duracion: number;
}

/** El vídeo de una parte: uno o varios archivos seguidos, en orden. */
export interface VideoParte {
  readonly trozos: readonly TrozoVideo[];
  /** Duración de la parte entera (la suma). */
  readonly duracion: number;
}

/**
 * Vídeos de las partes del partido abierto. Solo en memoria (un partido entero pesa mucho):
 * al volver a abrir el partido otro día se eligen otra vez de la galería o de los archivos.
 */
interface EstadoVideos {
  partidoId: string | null;
  videos: Partial<Record<Parte, VideoParte>>;
  /** Uno o varios archivos para la parte; se ordenan por nombre (así los numera la cámara). */
  fijar: (partidoId: string, parte: Parte, archivos: readonly File[]) => Promise<void>;
}

async function duracionDe(archivo: File): Promise<number> {
  try {
    const mb = await import("mediabunny");
    const input = new mb.Input({ source: new mb.BlobSource(archivo), formats: mb.ALL_FORMATS });
    const d = await input.computeDuration();
    return Number.isFinite(d) && d > 0 ? d : 0;
  } catch {
    return 0;
  }
}

const porNombre = (a: File, b: File) =>
  a.name.localeCompare(b.name, "es", { numeric: true, sensitivity: "base" });

export const useVideosPartido = create<EstadoVideos>()((set, get) => ({
  partidoId: null,
  videos: {},
  fijar: async (partidoId, parte, archivos) => {
    if (archivos.length === 0) return;
    const ordenados = [...archivos].sort(porNombre);
    const duraciones = await Promise.all(ordenados.map(duracionDe));
    const s = get();
    const actuales = s.partidoId === partidoId ? s.videos : {};
    const soltar = (v: VideoParte | undefined) =>
      v?.trozos.forEach((t) => URL.revokeObjectURL(t.url));
    if (s.partidoId !== partidoId) Object.values(s.videos).forEach(soltar);
    soltar(actuales[parte]);
    const trozos = ordenados.map((archivo, i) => ({
      archivo,
      url: URL.createObjectURL(archivo),
      duracion: duraciones[i]!,
    }));
    set({
      partidoId,
      videos: {
        ...actuales,
        [parte]: { trozos, duracion: duracionTotal(duraciones) },
      },
    });
  },
}));

export function videoDeParte(partidoId: string, parte: Parte): VideoParte | undefined {
  const s = useVideosPartido.getState();
  return s.partidoId === partidoId ? s.videos[parte] : undefined;
}

const duracionesDe = (v: VideoParte) => v.trozos.map((t) => t.duracion);

/** El archivo y el segundo dentro de él que corresponden al segundo `t` de la parte. */
export function puntoDeParte(v: VideoParte, t: number): { archivo: File; t: number } {
  const { indice, local } = trozoEn(duracionesDe(v), t);
  return { archivo: v.trozos[indice]!.archivo, t: local };
}

/** Un tramo de la parte (el clip de una jugada) en el archivo de la jugada. */
export function tramoDeParte(
  v: VideoParte,
  inicio: number,
  fin: number,
  centro: number,
): { archivo: File; inicio: number; fin: number; desde: number } {
  const r = tramoEnTrozo(duracionesDe(v), inicio, fin, centro);
  const desde = v.trozos.slice(0, r.indice).reduce((s, t) => s + t.duracion, 0);
  return { archivo: v.trozos[r.indice]!.archivo, inicio: r.inicio, fin: r.fin, desde };
}
