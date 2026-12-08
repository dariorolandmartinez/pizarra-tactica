import { colorCamisa, gananciasBlanco, rgbAHex, type RGB } from "@/core/vision/color";
import {
  aprenderEquipos,
  clasificarColor,
  type Colores,
  type EquipoVisto,
} from "@/core/vision/equipos";
import type { Muestra } from "@/core/vision/posesion";

/**
 * La IA que mira el vídeo (gratis y en el dispositivo): MediaPipe Object Detector (EfficientDet,
 * Apache 2.0) detecta personas y balón en los fotogramas que se van decodificando con
 * Mediabunny; el color de la camiseta separa los equipos. Devuelve las muestras para sacar la
 * posesión y las jugadas (core/vision/posesion).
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

export interface ResultadoVision {
  readonly muestras: Muestra[];
  readonly duracion: number;
  readonly fotogramas: number;
  /** Fracción de fotogramas analizados en los que se vio el balón. */
  readonly conBalon: number;
  readonly mediaJugadores: number;
  /** Color que la IA ha aprendido para cada equipo (para que se pueda comprobar). */
  readonly colorVisto: Partial<Record<EquipoVisto, string>>;
  /** Fracción de las personas vistas que ha asignado a cada equipo. */
  readonly reparto: Record<EquipoVisto, number>;
}

interface PersonaBruta {
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
  readonly color: RGB | null;
}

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

/** Ganancias del balance de blancos del fotograma, con una copia pequeña (rápido). */
function balanceDe(origen: CanvasImageSource, peq: Ctx): RGB {
  try {
    peq.drawImage(origen, 0, 0, 64, 36);
    const d = peq.getImageData(0, 0, 64, 36).data;
    const pix: RGB[] = [];
    for (let i = 0; i < d.length; i += 4) pix.push([d[i]!, d[i + 1]!, d[i + 2]!]);
    return gananciasBlanco(pix);
  } catch {
    return [1, 1, 1];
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
  readonly balon: boolean;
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

export async function analizarVideo(
  archivo: Blob,
  opciones: {
    colores: Colores;
    calidad: Calidad;
    alProgreso?: (fraccion: number) => void;
    senal?: AbortSignal;
  },
): Promise<ResultadoVision> {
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
      categoryAllowlist: ["person", "sports ball"],
    });
  let detector: Awaited<ReturnType<typeof crear>>;
  try {
    detector = await crear("GPU");
  } catch {
    detector = await crear("CPU");
  }

  try {
    const input = new mb.Input({ source: new mb.BlobSource(archivo), formats: mb.ALL_FORMATS });
    const pista = await input.getPrimaryVideoTrack();
    if (!pista) throw new Error("El archivo no tiene vídeo");
    const duracion = await input.computeDuration();
    // A resolución completa (hasta 1920): los jugadores lejanos son pocos píxeles y el color importa.
    const sink = new mb.CanvasSink(pista, { width: Math.min(1920, pista.displayWidth) });
    const paso = 1 / modelo.fps;
    let siguiente = 0;
    const brutos: {
      t: number;
      personas: PersonaBruta[];
      balon: Muestra["balon"];
      foco: NonNullable<Muestra["foco"]>;
    }[] = [];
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
            balon: cat.categoryName === "sports ball",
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
      const personas = sinRepetidas(cajas.filter((b) => !b.balon));
      // Fuera los que están muy cerca de la cámara (entrenador, banquillo): mucho más grandes.
      const alturas = personas.map((b) => b.h).sort((a, b) => a - b);
      const mediana = alturas[Math.floor(alturas.length / 2)] ?? 0;
      // También fuera los cortados por abajo (gente pegada a la cámara: banquillo, niños).
      const enCampo = personas.filter(
        (b) =>
          b.h <= Math.max(mediana * 2.5, H * 0.04) && b.h >= H * 0.012 && b.y + b.h < H * 0.985,
      );
      const ganancias = balanceDe(c, ctxPeq);
      const balonCaja = cajas.filter((b) => b.balon).sort((a, b) => b.score - a.score)[0];
      const balon = balonCaja
        ? { x: (balonCaja.x + balonCaja.w / 2) / W, y: (balonCaja.y + balonCaja.h / 2) / H }
        : null;
      const piesY = enCampo.map((b) => (b.y + b.h) / H).sort((a, b) => a - b);
      const foco = { x: 0.5, y: piesY[Math.floor(piesY.length / 2)] ?? 0.5 };
      brutos.push({
        t: f.timestamp,
        balon,
        foco,
        personas: enCampo.map((b) => ({
          x: (b.x + b.w / 2) / W,
          y: (b.y + b.h / 2) / H,
          ancho: b.w / W,
          alto: b.h / H,
          // Los muy pequeños (lejos) son una mancha: su color no es fiable.
          color: b.h >= H * 0.026 ? colorCamiseta(ctx, b, ganancias) : null,
        })),
      });
      if (duracion > 0) opciones.alProgreso?.(Math.min(0.99, f.timestamp / duracion));
      await esperar();
    }

    // Equipos por el color de la camiseta (aprendidos con lo visto en todo el vídeo).
    const colores = brutos
      .flatMap((b) => b.personas.map((p) => p.color))
      .filter((x): x is RGB => !!x);
    const salto = Math.max(1, Math.floor(colores.length / 4000));
    const modeloEquipos = aprenderEquipos(
      colores.filter((_, i) => i % salto === 0),
      opciones.colores,
    );
    const muestras: Muestra[] = brutos.map((b) => ({
      t: b.t,
      balon: b.balon,
      foco: b.foco,
      jugadores: b.personas.map((p) => ({
        x: p.x,
        y: p.y,
        ancho: p.ancho,
        alto: p.alto,
        equipo: p.color ? clasificarColor(p.color, modeloEquipos) : "otro",
      })),
    }));
    opciones.alProgreso?.(1);
    const n = brutos.length || 1;
    const colorVisto: Partial<Record<EquipoVisto, string>> = {};
    modeloEquipos.equipos.forEach((e, i) => {
      if (e !== "otro" && modeloEquipos.centros[i])
        colorVisto[e] = rgbAHex(modeloEquipos.centros[i]);
    });
    const reparto: Record<EquipoVisto, number> = { nosotros: 0, rival: 0, portero: 0, otro: 0 };
    const todos = muestras.flatMap((m) => m.jugadores);
    for (const j of todos) reparto[j.equipo] += 1 / (todos.length || 1);
    return {
      muestras,
      duracion,
      fotogramas: brutos.length,
      conBalon: brutos.filter((b) => b.balon).length / n,
      mediaJugadores: brutos.reduce((s, b) => s + b.personas.length, 0) / n,
      colorVisto,
      reparto,
    };
  } finally {
    detector.close();
  }
}
