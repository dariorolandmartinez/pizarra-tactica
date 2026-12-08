import type { ReactNode } from "react";
import {
  IconoCalendario,
  IconoCamiseta,
  IconoCampo,
  IconoClips,
  IconoGrafica,
  IconoLupa,
  IconoReloj,
} from "../iconos";
import type { ModuloSuite, Ruta } from "../rutas";

export type IdModulo = "pizarra" | ModuloSuite;

/** Una sección de la suite. Añadir un módulo nuevo = añadir una entrada aquí (y su ruta). */
export interface Modulo {
  readonly id: IdModulo;
  readonly nombre: string;
  readonly descripcion: string;
  /** Lo que tendrá (se muestra mientras está en preparación). */
  readonly incluye: readonly string[];
  readonly estado: "listo" | "preparacion";
  /** Principal = las del guion; futuro = módulos previstos más adelante. */
  readonly grupo: "principal" | "futuro";
  readonly icono: () => ReactNode;
  readonly ruta: Ruta;
}

export const MODULOS: readonly Modulo[] = [
  {
    id: "pizarra",
    nombre: "Pizarra táctica",
    descripcion: "Ejercicios y tácticas animadas por pasos, con asistente y vídeo MP4.",
    incluye: [],
    estado: "listo",
    grupo: "principal",
    icono: IconoCampo,
    ruta: { vista: "biblioteca" },
  },
  {
    id: "partidos",
    nombre: "Partidos y estadísticas",
    descripcion: "Analiza cada partido por partes y compara la 1ª con la 2ª.",
    incluye: [
      "Ficha del partido: rival, colores, 7 inicial, suplentes y hacia dónde se ataca en cada parte",
      "Vídeo de la 1ª y de la 2ª parte",
      "Panel por partes: posesión, tiros, goles, córners, pases por zonas y recuperación tras pérdida",
      "Avisos por tramos de 10 minutos («entre el 10 y el 20, el triple de pérdidas»)",
      "Preguntas libres sobre el partido",
    ],
    estado: "preparacion",
    grupo: "principal",
    icono: IconoGrafica,
    ruta: { vista: "modulo", modulo: "partidos" },
  },
  {
    id: "clips",
    nombre: "Clips y patrones",
    descripcion: "Estudia las jugadas en vídeo, dibuja encima y agrúpalas en packs.",
    incluye: [
      "Recortar jugadas (entrada y salida) y ponerles nombre",
      "Dibujar sobre el vídeo: flechas, zonas, focos y textos",
      "Buscador de jugadas: pérdidas en campo propio, paredes, robos tras pérdida…",
      "Jugadas que se repiten (patrones), agrupadas con sus clips",
      "Packs: carpetas de clips de varios partidos",
    ],
    estado: "preparacion",
    grupo: "principal",
    icono: IconoClips,
    ruta: { vista: "modulo", modulo: "clips" },
  },
  {
    id: "jugadores",
    nombre: "Jugadores",
    descripcion: "La ficha de cada dorsal de la convocatoria.",
    incluye: [
      "Convocatoria: 7 inicial y suplentes",
      "Pases por zona, pérdidas, recuperaciones, goles y asistencias",
      "Sus clips en un toque",
    ],
    estado: "preparacion",
    grupo: "principal",
    icono: IconoCamiseta,
    ruta: { vista: "modulo", modulo: "jugadores" },
  },
  {
    id: "planificador",
    nombre: "Planificador de sesiones",
    descripcion: "Sesiones de entrenamiento con ejercicios de la pizarra, tiempos y objetivos.",
    incluye: [],
    estado: "preparacion",
    grupo: "futuro",
    icono: IconoCalendario,
    ruta: { vista: "modulo", modulo: "planificador" },
  },
  {
    id: "minutos",
    nombre: "Minutos y plantilla",
    descripcion: "Minutos jugados, convocatorias y cambios de cada jugador.",
    incluye: [],
    estado: "preparacion",
    grupo: "futuro",
    icono: IconoReloj,
    ruta: { vista: "modulo", modulo: "minutos" },
  },
  {
    id: "scouting",
    nombre: "Scouting de rivales y ABP",
    descripcion: "Fichas de rivales y jugadas a balón parado.",
    incluye: [],
    estado: "preparacion",
    grupo: "futuro",
    icono: IconoLupa,
    ruta: { vista: "modulo", modulo: "scouting" },
  },
];

export function moduloDeRuta(r: Ruta): Modulo {
  const id: IdModulo = r.vista === "modulo" ? r.modulo : "pizarra";
  return MODULOS.find((m) => m.id === id) ?? MODULOS[0]!;
}
