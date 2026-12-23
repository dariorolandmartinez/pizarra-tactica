import { detectarBalon, type BalonVisto } from "@/core/vision/balon/detectar";

/** Busca el balón en otro hilo para no frenar a la IA que mira a los jugadores. */

export interface PeticionBalon {
  readonly id: number;
  readonly ancho: number;
  readonly alto: number;
  readonly datos: ArrayBuffer;
}
export interface RespuestaBalon {
  readonly id: number;
  readonly balon: BalonVisto | null;
}

const ambito = self as unknown as {
  onmessage: ((e: MessageEvent<PeticionBalon>) => void) | null;
  postMessage(m: RespuestaBalon): void;
};

ambito.onmessage = (e) => {
  const { id, ancho, alto, datos } = e.data;
  let balon: BalonVisto | null = null;
  try {
    balon = detectarBalon({ ancho, alto, datos: new Uint8ClampedArray(datos) });
  } catch {
    balon = null;
  }
  ambito.postMessage({ id, balon });
};
