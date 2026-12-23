import { ANCHO_BALON } from "@/core/vision/balon/candidatos";
import type { BalonVisto } from "@/core/vision/balon/detectar";
import type { PeticionBalon, RespuestaBalon } from "./balon.worker";

/**
 * Busca el balón en cada fotograma con el detector propio (`core/vision/balon`): copia la imagen
 * a 1280 px de ancho (como se entrenó) y la manda a un hilo aparte (Web Worker), así trabaja a la
 * vez que MediaPipe mira a los jugadores. Si el navegador no deja crear el hilo, lo hace aquí.
 * Devuelve el centro del balón en fracciones de la imagen (0–1) o null.
 */
export interface BuscadorBalon {
  buscar(
    origen: CanvasImageSource,
    ancho: number,
    alto: number,
  ): Promise<{ x: number; y: number } | null>;
  cerrar(): void;
}

export function crearBuscadorBalon(): BuscadorBalon {
  const lienzo = document.createElement("canvas");
  const ctx = lienzo.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  let trabajador: Worker | null = null;
  const esperando = new Map<number, (b: BalonVisto | null) => void>();
  let siguienteId = 0;
  let local: typeof import("@/core/vision/balon/detectar") | null = null;

  const sinHilo = () => {
    trabajador?.terminate();
    trabajador = null;
    // Lo que estaba en camino se da por no visto.
    for (const r of esperando.values()) r(null);
    esperando.clear();
  };
  try {
    trabajador = new Worker(new URL("./balon.worker.ts", import.meta.url), { type: "module" });
    trabajador.onmessage = (e: MessageEvent<RespuestaBalon>) => {
      const r = esperando.get(e.data.id);
      esperando.delete(e.data.id);
      r?.(e.data.balon);
    };
    trabajador.onerror = sinHilo;
  } catch {
    trabajador = null;
  }

  return {
    async buscar(origen, ancho, alto) {
      const w = ANCHO_BALON;
      const h = Math.max(2, Math.round((alto / ancho) * w));
      if (lienzo.width !== w || lienzo.height !== h) {
        lienzo.width = w;
        lienzo.height = h;
      }
      ctx.drawImage(origen, 0, 0, w, h);
      const img = ctx.getImageData(0, 0, w, h);
      let balon: BalonVisto | null;
      if (trabajador) {
        const id = siguienteId++;
        const promesa = new Promise<BalonVisto | null>((r) => esperando.set(id, r));
        const peticion: PeticionBalon = { id, ancho: w, alto: h, datos: img.data.buffer };
        trabajador.postMessage(peticion, [img.data.buffer]);
        balon = await promesa;
      } else {
        local ??= await import("@/core/vision/balon/detectar");
        balon = local.detectarBalon({ ancho: w, alto: h, datos: img.data });
      }
      return balon ? { x: balon.x / w, y: balon.y / h } : null;
    },
    cerrar() {
      trabajador?.terminate();
      trabajador = null;
    },
  };
}
