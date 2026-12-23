import { candidatosBalon, type CandidatoBalon, type ImagenRGBA } from "./candidatos";
import { PESOS_BALON_BASE64 } from "./pesos";
import { LADO_PARCHE, logitBalon, parche, sigmoide, type PesosRed } from "./red";

/**
 * Detector del balón para la cámara de Darío (XbotGo baja en la banda, balón de 5–30 px):
 * candidatos (puntos claros y redondos sobre el césped) + la red pequeña que mira cada uno.
 * Se queda con el mejor si la red está segura (> 0,8).
 *
 * Medido en su partido (vs Maracena) con imágenes que no se usaron para entrenar: en los
 * momentos con el balón a la vista lo encuentra en 10 de 13; cuando lo marca, acierta ~3 de
 * cada 4 veces (fallos típicos: la marca blanca del césped, botas blancas, cosas detrás de la
 * valla). La IA anterior (MediaPipe «sports ball») acertaba mucho menos.
 */

export const UMBRAL_BALON = 0.8;

export interface BalonVisto {
  /** Centro en píxeles de la imagen analizada (1280 px de ancho). */
  readonly x: number;
  readonly y: number;
  /** Seguridad de la red (0–1). */
  readonly puntuacion: number;
  readonly escala: 1 | 2;
}

function decodificar(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const vista = new DataView(bytes.buffer);
  const out = new Float32Array(bytes.length / 4);
  for (let i = 0; i < out.length; i++) out[i] = vista.getFloat32(i * 4, true);
  return out;
}

let cache: PesosRed | null = null;

export function pesosBalon(): PesosRed {
  if (!cache) {
    const p = PESOS_BALON_BASE64;
    cache = {
      c1: decodificar(p.c1),
      b1: decodificar(p.b1),
      c2: decodificar(p.c2),
      b2: decodificar(p.b2),
      c3: decodificar(p.c3),
      b3: decodificar(p.b3),
      d1: decodificar(p.d1),
      e1: decodificar(p.e1),
      d2: decodificar(p.d2),
      e2: decodificar(p.e2),
    };
  }
  return cache;
}

/** Todos los candidatos con la seguridad de la red, de más a menos seguro. */
export function puntuarCandidatos(
  img: ImagenRGBA,
  pesos: PesosRed = pesosBalon(),
): (CandidatoBalon & { puntuacion: number })[] {
  const buf = new Float32Array(LADO_PARCHE * LADO_PARCHE * 3);
  return candidatosBalon(img)
    .map((c) => ({ ...c, puntuacion: sigmoide(logitBalon(pesos, parche(img, c, buf))) }))
    .sort((a, b) => b.puntuacion - a.puntuacion);
}

/** El balón de la imagen (1280 px de ancho) o null si la red no está segura de ninguno. */
export function detectarBalon(
  img: ImagenRGBA,
  umbral = UMBRAL_BALON,
  pesos: PesosRed = pesosBalon(),
): BalonVisto | null {
  const buf = new Float32Array(LADO_PARCHE * LADO_PARCHE * 3);
  let mejor: BalonVisto | null = null;
  let mejorZ = -Infinity;
  for (const c of candidatosBalon(img)) {
    const z = logitBalon(pesos, parche(img, c, buf));
    if (z > mejorZ) {
      mejorZ = z;
      mejor = { x: c.x, y: c.y, escala: c.escala, puntuacion: sigmoide(z) };
    }
  }
  return mejor && mejor.puntuacion > umbral ? mejor : null;
}
