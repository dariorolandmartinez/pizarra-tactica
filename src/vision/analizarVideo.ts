import { colorCamisa, gananciasBlanco, type RGB } from "@/core/vision/color";
import { desplazamiento, perfilColumnas } from "@/core/vision/giro";
import type { FotogramaVisto, PersonaVista, RecorteJugador } from "@/core/vision/interpretar";
import { crearBuscadorBalon } from "./buscadorBalon";

/**
 * La IA que mira el vídeo (gratis y en el dispositivo): MediaPipe Object Detector (EfficientDet,
 * Apache 2.0) detecta las personas en los fotogramas que se van decodificando con Mediabunny,
 * con el color de la camiseta de cada uno, y el detector propio del balón
 * (`core/vision/balon`, en otro hilo) busca el balón: el «sports ball» de MediaPipe casi nunca
 * lo veía con la cámara de Darío y confundía la marca blanca del césped. Devuelve lo visto (se guarda y se
 * interpreta aparte, al instante: core/vision/interpretar) y unos recortes de jugadores para que
 * Darío le enseñe a la IA quién es de cada equipo.
 */
export const MODELOS = {
  rapida: {
    url: "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite",
    fps: 3,
  },
  precisa: {
    url: "https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite2/float16/1/efficientdet_lite2.tflite",
    fps: 5,
  },
} as const;
export type Calidad = keyof typeof MODELOS;

export interface LoVisto {
  readonly duracion: number;
  readonly fotogramas: FotogramaVisto[];
  readonly recortes: RecorteJugador[];
}

/** Momentos de la parte (fracción de la duración) de los que se guardan recortes de jugadores. */
const MOMENTOS_RECORTE = [0.1, 0.3, 0.5, 0.7, 0.9];
const RECORTES_POR_MOMENTO = 12;

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Color del pecho (zona central alta de la caja), sin el césped y con el balance de blancos. */
function colorCamiseta(
  ctx: Ctx,
  caja: { x: number; y: number; w: number; h: number },
  ganancias: RGB,
): RGB | null {
  const x0 = Math.round(caja.x + caja.w * 0.25);
  const y0 = Math.round(caja.y + caja.h * 0.15);
  const ww = Math.max(1, Math.round(caja.w * 0.5));
  const hh = Math.max(1, Math.round(caja.h * 0.38));
  try {
    const d = ctx.getImageData(x0, y0, ww, hh).data;
    const pix: RGB[] = [];
    for (let i = 0; i < d.length; i += 4) pix.push([d[i]!, d[i + 1]!, d[i + 2]!]);
    return colorCamisa(pix, ganancias);
  } catch {
    return null;
  }
}

/**
 * Balance de blancos de la imagen (con una copia pequeña, rápido) y qué parte de ella es verde
 * (0–1). El verde se mira en el color tal cual (verde > rojo + 8, verde > azul + 4, verde > 50,
 * como el detector del balón): la prueba del color de camiseta toma el césped al sol por flúor.
 */
function balanceDe(origen: CanvasImageSource, peq: Ctx): { ganancias: RGB; verde: number } {
  try {
    peq.drawImage(origen, 0, 0, 64, 36);
    const d = peq.getImageData(0, 0, 64, 36).data;
    const pix: RGB[] = [];
    for (let i = 0; i < d.length; i += 4) pix.push([d[i]!, d[i + 1]!, d[i + 2]!]);
    const ganancias = gananciasBlanco(pix);
    const verdes = pix.filter(([r, g, b]) => g > r + 8 && g > b + 4 && g > 50).length;
    return { ganancias, verde: verdes / (pix.length || 1) };
  } catch {
    return { ganancias: [1, 1, 1], verde: 1 };
  }
}

/**
 * Cede el turno al navegador entre fotogramas. Con MessageChannel y no con setTimeout: en una
 * pestaña en segundo plano Chrome retrasa los temporizadores (hasta 1 minuto) y el análisis se
 * quedaría casi parado.
 */
const canal = typeof MessageChannel === "undefined" ? null : new MessageChannel();
const esperar = () =>
  new Promise<void>((r) => {
    if (!canal) return void setTimeout(r, 0);
    canal.port1.onmessage = () => r();
    canal.port2.postMessage(0);
  });

interface Caja {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly score: number;
}
interface Deteccion {
  readonly boundingBox?: { originX: number; originY: number; width: number; height: number };
  readonly categories: readonly { categoryName: string; score: number }[];
}

/** Cuadrícula de 3 × 2 trozos que se solapan un poco. */
function trozos(W: number, H: number) {
  const cols = 3;
  const filas = 2;
  const tw = Math.round((W / cols) * 1.2);
  const th = Math.round((H / filas) * 1.2);
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (let r = 0; r < filas; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({
        x: Math.max(0, Math.min(W - tw, Math.round((c * W) / cols - tw * 0.08))),
        y: Math.max(0, Math.min(H - th, Math.round((r * H) / filas - th * 0.08))),
        w: tw,
        h: th,
      });
    }
  }
  return out;
}

function solape(a: Caja, b: Caja): number {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inter = x * y;
  return inter / Math.min(a.w * a.h, b.w * b.h);
}

/** Une las detecciones repetidas (imagen entera y trozos): se queda la de más puntuación. */
function sinRepetidas(cajas: readonly Caja[]): Caja[] {
  const orden = [...cajas].sort((a, b) => b.score - a.score);
  const elegidas: Caja[] = [];
  for (const c of orden) if (!elegidas.some((e) => solape(e, c) > 0.5)) elegidas.push(c);
  return elegidas;
}

/** Recorte de un jugador como JPEG pequeño (120 px de alto) para enseñarle a la IA. */
async function recorte(
  origen: CanvasImageSource,
  caja: { x: number; y: number; w: number; h: number },
  lienzo: HTMLCanvasElement,
): Promise<Blob | null> {
  const margen = caja.h * 0.1;
  const x = caja.x - margen / 2;
  const y = caja.y - margen;
  const w = caja.w + margen;
  const h = caja.h + margen * 1.5;
  lienzo.height = 120;
  lienzo.width = Math.max(30, Math.round((w / h) * 120));
  lienzo.getContext("2d")!.drawImage(origen, x, y, w, h, 0, 0, lienzo.width, lienzo.height);
  return new Promise((res) => lienzo.toBlob(res, "image/jpeg", 0.85));
}

export async function analizarVideo(
  archivo: Blob,
  opciones: {
    calidad: Calidad;
    /** Para los ids de los recortes (p. ej. «1» para la 1ª parte). */
    prefijo: string;
    alProgreso?: (fraccion: number) => void;
    senal?: AbortSignal;
  },
): Promise<LoVisto> {
  const [{ ObjectDetector, FilesetResolver }, mb] = await Promise.all([
    import("@mediapipe/tasks-vision"),
    import("mediabunny"),
  ]);
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const fileset = await FilesetResolver.forVisionTasks(`${base}/mediapipe`);
  const modelo = MODELOS[opciones.calidad];
  const crear = (delegate: "GPU" | "CPU") =>
    ObjectDetector.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: modelo.url, delegate },
      runningMode: "IMAGE",
      scoreThreshold: 0.2,
      maxResults: 50,
      categoryAllowlist: ["person"],
    });
  let detector: Awaited<ReturnType<typeof crear>>;
  try {
    detector = await crear("GPU");
  } catch {
    detector = await crear("CPU");
  }
  const buscador = crearBuscadorBalon();
  const balones: Promise<{ x: number; y: number } | null>[] = [];

  try {
    const input = new mb.Input({ source: new mb.BlobSource(archivo), formats: mb.ALL_FORMATS });
    const pista = await input.getPrimaryVideoTrack();
    if (!pista) throw new Error("El archivo no tiene vídeo");
    const duracion = await input.computeDuration();
    // A resolución completa (hasta 1920): los jugadores lejanos son pocos píxeles y el color importa.
    const sink = new mb.CanvasSink(pista, { width: Math.min(1920, pista.displayWidth) });
    const paso = 1 / modelo.fps;
    let siguiente = 0;
    const brutos: FotogramaVisto[] = [];
    const recortes: RecorteJugador[] = [];
    const lienzoRecorte = document.createElement("canvas");
    let momento = 0;
    // Giro de la cámara: perfil de columnas de una copia pequeña en grises.
    const GW = 192;
    const GH = 108;
    const lienzoGiro = document.createElement("canvas");
    lienzoGiro.width = GW;
    lienzoGiro.height = GH;
    const ctxGiro = lienzoGiro.getContext("2d", { willReadFrequently: true })!;
    const grises = new Uint8Array(GW * GH);
    let perfilPrevio: Float64Array | null = null;
    let giro = 0;
    const trozo = document.createElement("canvas");
    const ctxTrozo = trozo.getContext("2d")!;
    const peq = document.createElement("canvas");
    peq.width = 64;
    peq.height = 36;
    const ctxPeq = peq.getContext("2d", { willReadFrequently: true })!;

    for await (const f of sink.canvases(0)) {
      if (opciones.senal?.aborted) throw new DOMException("Análisis cancelado", "AbortError");
      if (f.timestamp + 1e-6 < siguiente) continue;
      siguiente = f.timestamp + paso;
      const c = f.canvas;
      const W = c.width;
      const H = c.height;
      const ctx = c.getContext("2d") as Ctx | null;
      if (!ctx) continue;
      // La imagen entera y una cuadrícula de 3 × 2 trozos (los jugadores lejanos son pequeños).
      const cajas: Caja[] = [];
      const anadir = (res: { detections: Deteccion[] }, ox: number, oy: number, esc: number) => {
        for (const d of res.detections) {
          const b = d.boundingBox;
          const cat = d.categories[0];
          if (!b || !cat) continue;
          cajas.push({
            x: ox + b.originX * esc,
            y: oy + b.originY * esc,
            w: b.width * esc,
            h: b.height * esc,
            score: cat.score,
          });
        }
      };
      anadir(detector.detect(c), 0, 0, 1);
      for (const t of trozos(W, H)) {
        trozo.width = t.w;
        trozo.height = t.h;
        ctxTrozo.drawImage(c, t.x, t.y, t.w, t.h, 0, 0, t.w, t.h);
        anadir(detector.detect(trozo), t.x, t.y, 1);
      }
      const personas = sinRepetidas(cajas);
      // Fuera los que están muy cerca de la cámara (entrenador, banquillo): mucho más grandes.
      const alturas = personas.map((b) => b.h).sort((a, b) => a - b);
      const mediana = alturas[Math.floor(alturas.length / 2)] ?? 0;
      // También fuera los cortados por abajo (gente pegada a la cámara: banquillo, niños).
      const enCampo = personas.filter(
        (b) =>
          b.h <= Math.max(mediana * 2.5, H * 0.04) && b.h >= H * 0.012 && b.y + b.h < H * 0.985,
      );
      const { ganancias, verde } = balanceDe(c, ctxPeq);
      // El balón, en otro hilo; como mucho 2 imágenes esperando (cada una ocupa ~3,7 MB).
      balones.push(buscador.buscar(c, W, H));
      if (balones.length > 2) await balones[balones.length - 3];
      const piesY = enCampo.map((b) => (b.y + b.h) / H).sort((a, b) => a - b);
      const foco = { x: 0.5, y: piesY[Math.floor(piesY.length / 2)] ?? 0.5 };
      const vistas: PersonaVista[] = enCampo.map((b) => ({
        x: (b.x + b.w / 2) / W,
        y: (b.y + b.h / 2) / H,
        ancho: b.w / W,
        alto: b.h / H,
        // Los muy pequeños (lejos) son una mancha: su color no es fiable.
        color: b.h >= H * 0.026 ? colorCamiseta(ctx, b, ganancias) : null,
      }));
      ctxGiro.drawImage(c, 0, 0, GW, GH);
      const px = ctxGiro.getImageData(0, 0, GW, GH).data;
      for (let i = 0, j = 0; j < grises.length; i += 4, j++) {
        grises[j] = (px[i]! * 3 + px[i + 1]! * 4 + px[i + 2]!) >> 3;
      }
      const perfil = perfilColumnas(grises, GW, GH);
      if (perfilPrevio) {
        const { dx, calidad } = desplazamiento(perfilPrevio, perfil, 64);
        if (calidad >= 0.3) giro -= dx / GW;
      }
      perfilPrevio = perfil;
      brutos.push({ t: f.timestamp, balon: null, foco, personas: vistas, giro, verde });
      // En unos pocos momentos, recortes de los jugadores más grandes (los que mejor se ven).
      const objetivo = MOMENTOS_RECORTE[momento];
      if (objetivo !== undefined && duracion > 0 && f.timestamp >= objetivo * duracion) {
        momento++;
        const candidatos = enCampo
          .map((b, i) => ({ b, color: vistas[i]!.color }))
          .filter((x): x is { b: Caja; color: RGB } => !!x.color)
          .sort((a, b) => b.b.h - a.b.h)
          .slice(0, RECORTES_POR_MOMENTO);
        for (const [i, { b, color }] of candidatos.entries()) {
          const imagen = await recorte(c, b, lienzoRecorte);
          if (imagen) {
            recortes.push({
              id: `${opciones.prefijo}-${momento}-${i}`,
              t: f.timestamp,
              color,
              imagen,
            });
          }
        }
      }
      if (duracion > 0) opciones.alProgreso?.(Math.min(0.99, f.timestamp / duracion));
      await esperar();
    }

    const vistos = await Promise.all(balones);
    const fotogramas = brutos.map((f, i) => ({ ...f, balon: vistos[i] ?? null }));
    opciones.alProgreso?.(1);
    return { duracion, fotogramas, recortes };
  } finally {
    detector.close();
    buscador.cerrar();
  }
}
