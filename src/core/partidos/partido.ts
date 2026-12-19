import { nuevoId } from "../util/id";

/**
 * Partidos analizados con la botonera: Darío etiqueta jugadas (con el vídeo o en directo) y la
 * app calcula las estadísticas. Tiempos en segundos desde el inicio de cada parte.
 */
export type Parte = 1 | 2;
export type Zona = "propio" | "rival";
export type Lado = "nosotros" | "rival";

export type TipoEvento =
  | "gol"
  | "tiroPuerta"
  | "tiroFuera"
  | "corner"
  | "perdida"
  | "recuperacion"
  | "balonLargo"
  | "salidaBalon"
  | "golRival"
  | "parada"
  | "tiroRivalFuera"
  | "cornerRival"
  | "balonLargoRival"
  | "posesionNuestra"
  | "posesionRival"
  | "cambio";

export interface DefinicionEvento {
  readonly tipo: TipoEvento;
  readonly nombre: string;
  /** Plural para listas y avisos («pérdidas»). */
  readonly plural: string;
  readonly lado: Lado;
  /** Tecla rápida en el ordenador. */
  readonly tecla: string;
  /** Quién tiene el balón después (para estimar la posesión). */
  readonly posesionDespues: Lado | null;
  /** Si tiene sentido decir en qué campo pasó y qué dorsal nuestro intervino. */
  readonly conZona: boolean;
  readonly conDorsal: boolean;
}

export const EVENTOS: Record<TipoEvento, DefinicionEvento> = {
  gol: d("gol", "Gol", "goles", "nosotros", "G", "rival", false, true),
  tiroPuerta: d(
    "tiroPuerta",
    "Tiro a puerta",
    "tiros a puerta",
    "nosotros",
    "T",
    null,
    false,
    true,
  ),
  tiroFuera: d("tiroFuera", "Tiro fuera", "tiros fuera", "nosotros", "F", "rival", false, true),
  corner: d(
    "corner",
    "Córner a favor",
    "córners a favor",
    "nosotros",
    "C",
    "nosotros",
    false,
    false,
  ),
  perdida: d("perdida", "Pérdida", "pérdidas", "nosotros", "P", "rival", true, true),
  recuperacion: d(
    "recuperacion",
    "Recuperación",
    "recuperaciones",
    "nosotros",
    "R",
    "nosotros",
    true,
    true,
  ),
  balonLargo: d("balonLargo", "Balón largo", "balones largos", "nosotros", "L", null, true, true),
  salidaBalon: d(
    "salidaBalon",
    "Salida de balón",
    "salidas de balón",
    "nosotros",
    "B",
    "nosotros",
    false,
    true,
  ),
  golRival: d("golRival", "Gol rival", "goles en contra", "rival", "1", "nosotros", false, false),
  parada: d("parada", "Parada", "paradas", "rival", "2", "nosotros", false, true),
  tiroRivalFuera: d(
    "tiroRivalFuera",
    "Tiro rival fuera",
    "tiros rivales fuera",
    "rival",
    "3",
    "nosotros",
    false,
    false,
  ),
  cornerRival: d(
    "cornerRival",
    "Córner en contra",
    "córners en contra",
    "rival",
    "4",
    "rival",
    false,
    false,
  ),
  balonLargoRival: d(
    "balonLargoRival",
    "Balón largo rival",
    "balones largos rivales",
    "rival",
    "5",
    null,
    false,
    false,
  ),
  posesionNuestra: d(
    "posesionNuestra",
    "Balón nuestro",
    "cambios de posesión",
    "nosotros",
    "N",
    "nosotros",
    false,
    false,
  ),
  posesionRival: d(
    "posesionRival",
    "Balón suyo",
    "cambios de posesión",
    "rival",
    "S",
    "rival",
    false,
    false,
  ),
  cambio: d("cambio", "Cambio", "cambios", "nosotros", "X", null, false, false),
};

function d(
  tipo: TipoEvento,
  nombre: string,
  plural: string,
  lado: Lado,
  tecla: string,
  posesionDespues: Lado | null,
  conZona: boolean,
  conDorsal: boolean,
): DefinicionEvento {
  return { tipo, nombre, plural, lado, tecla, posesionDespues, conZona, conDorsal };
}

/** Orden de la botonera. */
export const BOTONERA_NOSOTROS: readonly TipoEvento[] = [
  "gol",
  "tiroPuerta",
  "tiroFuera",
  "corner",
  "perdida",
  "recuperacion",
  "balonLargo",
  "salidaBalon",
  "cambio",
];
export const BOTONERA_RIVAL: readonly TipoEvento[] = [
  "golRival",
  "parada",
  "tiroRivalFuera",
  "cornerRival",
  "balonLargoRival",
];
export const BOTONERA_POSESION: readonly TipoEvento[] = ["posesionNuestra", "posesionRival"];

export interface Convocado {
  readonly dorsal: number;
  readonly nombre: string;
  readonly titular: boolean;
}

export interface Partido {
  readonly id: string;
  readonly rival: string;
  readonly fecha: number;
  readonly campo: "f7" | "f11";
  readonly colorPropio: string;
  readonly colorRival: string;
  /** Color de la camiseta de nuestro portero (para que la IA del vídeo lo distinga). */
  readonly colorPortero?: string;
  readonly convocatoria: readonly Convocado[];
  /** Duración de cada parte en segundos, si se conoce (vídeo o cronómetro). */
  readonly duracionParte: readonly [number | null, number | null];
  /**
   * Lo que Darío le ha enseñado a la IA: id del recorte de un jugador → su equipo
   * («nosotros», «rival», «portero» u «otro»).
   */
  readonly ensenanza?: Readonly<Record<string, "nosotros" | "rival" | "portero" | "otro">>;
  /**
   * Cámara en el centro del campo: hacia dónde atacamos en la 1ª parte visto desde la cámara (en
   * la 2ª, al revés). Con esto la IA calcula el campo de cada jugada por el giro de la cámara.
   */
  readonly camaraCentro?: "derecha" | "izquierda";
  readonly creado: number;
}

export interface Evento {
  readonly id: string;
  readonly partidoId: string;
  readonly parte: Parte;
  readonly t: number;
  readonly tipo: TipoEvento;
  readonly zona?: Zona;
  readonly dorsal?: number;
  /** «ia» si la ha detectado la IA mirando el vídeo (si no, la marcó Darío). */
  readonly fuente?: "ia";
  /** Etiquetas libres («conducción», «central conduce», «robo antes de 3 s»…). */
  readonly etiquetas?: readonly string[];
  /** Darío ha confirmado que esta jugada de la IA está bien (sirve para entrenarla). */
  readonly revision?: "bien";
  /** En un cambio: el dorsal que entra (el que sale va en `dorsal`). */
  readonly entra?: number;
  /** El campo lo calculó la IA (por el giro de la cámara), no Darío. */
  readonly zonaAuto?: true;
  /** La propuso la IA («posibles córners y tiros») y Darío dijo qué fue. */
  readonly propuesta?: true;
}

export function crearPartido(
  datos: Omit<Partido, "id" | "creado" | "duracionParte">,
  ahora: number = Date.now(),
): Partido {
  return { ...datos, id: nuevoId(), creado: ahora, duracionParte: [null, null] };
}

export function crearEvento(partidoId: string, parte: Parte, t: number, tipo: TipoEvento): Evento {
  return { id: nuevoId(), partidoId, parte, t: Math.max(0, Math.round(t * 10) / 10), tipo };
}

/** «1 4 5 8, 10» → [1, 4, 5, 8, 10] (sin repetir, en orden de escritura). */
export function leerDorsales(texto: string): number[] {
  const vistos = new Set<number>();
  for (const m of texto.matchAll(/\d{1,2}/g)) vistos.add(Number(m[0]));
  return [...vistos].filter((n) => n > 0);
}

/** Convocatoria a partir de los dorsales del 7 inicial y de los suplentes. */
export function convocatoriaDe(
  titulares: readonly number[],
  suplentes: readonly number[],
  nombres: ReadonlyMap<number, string> = new Map(),
): Convocado[] {
  const vistos = new Set<number>();
  const lista: Convocado[] = [];
  for (const [dorsales, titular] of [
    [titulares, true],
    [suplentes, false],
  ] as const) {
    for (const dorsal of dorsales) {
      if (vistos.has(dorsal)) continue;
      vistos.add(dorsal);
      lista.push({ dorsal, nombre: nombres.get(dorsal) ?? "", titular });
    }
  }
  return lista;
}

/** «12:05» o «1ª 12:05». */
export function minuto(t: number): string {
  const s = Math.max(0, Math.floor(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Cronómetro para etiquetar en directo (sin vídeo). */
export interface Cronometro {
  readonly acumulado: number;
  /** Momento (ms) en que se puso en marcha, o null si está parado. */
  readonly desde: number | null;
}

export const CRONO_PARADO: Cronometro = { acumulado: 0, desde: null };

export function tiempoCrono(c: Cronometro, ahora: number): number {
  return c.acumulado + (c.desde === null ? 0 : (ahora - c.desde) / 1000);
}

export function alternarCrono(c: Cronometro, ahora: number): Cronometro {
  return c.desde === null
    ? { acumulado: c.acumulado, desde: ahora }
    : { acumulado: tiempoCrono(c, ahora), desde: null };
}
