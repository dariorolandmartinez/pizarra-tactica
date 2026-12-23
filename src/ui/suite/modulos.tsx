import type { ReactNode } from "react";
import { IconoAjustes, IconoCampo, IconoClips, IconoGrafica, IconoSesion } from "../iconos";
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
  readonly grupo: "principal" | "futuro" | "sistema";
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
    id: "sesiones",
    nombre: "Sesiones",
    descripcion:
      "Junta ejercicios en una sesión con minutos, material y consignas, y sácala en PDF.",
    incluye: [],
    estado: "listo",
    grupo: "principal",
    icono: IconoSesion,
    ruta: { vista: "modulo", modulo: "sesiones" },
  },
  {
    id: "partidos",
    nombre: "Partidos y estadísticas",
    descripcion: "Añade el vídeo, analízalo con IA y saca estadísticas, jugadas y clips.",
    incluye: [
      "Ficha del partido: rival, colores, 7 inicial, suplentes y hacia dónde se ataca en cada parte",
      "Vídeo de la 1ª y de la 2ª parte",
      "Panel por partes: posesión, tiros, goles, córners, pases por zonas y recuperación tras pérdida",
      "Avisos por tramos de 10 minutos («entre el 10 y el 20, el triple de pérdidas»)",
      "Preguntas libres sobre el partido",
    ],
    estado: "listo",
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
    estado: "listo",
    grupo: "principal",
    icono: IconoClips,
    ruta: { vista: "modulo", modulo: "clips" },
  },
  {
    id: "ajustes",
    nombre: "Ajustes",
    descripcion: "Tu cuenta de Google para tener lo mismo en el móvil, la tablet y el portátil.",
    incluye: [],
    estado: "listo",
    grupo: "sistema",
    icono: IconoAjustes,
    ruta: { vista: "modulo", modulo: "ajustes" },
  },
];

/**
 * «Jugadores» se quitó del menú (Darío, 9-dic-2026: lo lleva con otra app). La pantalla sigue en
 * `ui/partidos/ModuloJugadores` y la ruta #/jugadores funciona: para volver a ponerla, añadir aquí
 * su entrada (id «jugadores», icono IconoCamiseta, ruta { vista: "modulo", modulo: "jugadores" }).
 */
export function moduloDeRuta(r: Ruta): Modulo {
  const id: IdModulo =
    r.vista === "modulo"
      ? r.modulo
      : r.vista === "partido"
        ? "partidos"
        : r.vista === "sesion"
          ? "sesiones"
          : "pizarra";
  return MODULOS.find((m) => m.id === id) ?? MODULOS[0]!;
}
