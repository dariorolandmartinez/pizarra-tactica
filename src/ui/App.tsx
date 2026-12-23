"use client";

import { VisorMedia } from "./analisis/VisorMedia";
import Biblioteca from "./biblioteca/Biblioteca";
import EditorApp from "./editor/EditorApp";
import { ModuloClips } from "./clips/ModuloClips";
import { ModuloAjustes } from "./ajustes/ModuloAjustes";
import { ModuloJugadores } from "./partidos/ModuloJugadores";
import { ModuloPartidos } from "./partidos/ModuloPartidos";
import { PaginaPartido } from "./partidos/PaginaPartido";
import { useRuta } from "./rutas";
import { ModuloSesiones } from "./sesiones/ModuloSesiones";
import { PaginaSesion } from "./sesiones/PaginaSesion";
import { moduloDeRuta } from "./suite/modulos";
import { PaginaModulo } from "./suite/PaginaModulo";
import { Suite } from "./suite/Suite";

/**
 * Raíz de la app: la suite con su menú lateral (pizarra y demás secciones) o, a pantalla
 * completa, el editor de un ejercicio. El visor de vídeo/imagen está siempre disponible.
 */
export default function App() {
  const ruta = useRuta();
  return (
    <>
      {ruta.vista === "ejercicio" ? (
        <EditorApp key={ruta.id} id={ruta.id} />
      ) : (
        <Suite ruta={ruta}>
          {ruta.vista === "biblioteca" ? (
            <Biblioteca />
          ) : ruta.vista === "partido" ? (
            <PaginaPartido key={ruta.id} id={ruta.id} />
          ) : ruta.vista === "sesion" ? (
            <PaginaSesion key={ruta.id} id={ruta.id} />
          ) : ruta.modulo === "sesiones" ? (
            <ModuloSesiones />
          ) : ruta.modulo === "clips" ? (
            <ModuloClips />
          ) : ruta.modulo === "partidos" ? (
            <ModuloPartidos />
          ) : ruta.modulo === "jugadores" ? (
            <ModuloJugadores />
          ) : ruta.modulo === "ajustes" ? (
            <ModuloAjustes />
          ) : (
            <PaginaModulo modulo={moduloDeRuta(ruta)} />
          )}
        </Suite>
      )}
      <VisorMedia />
    </>
  );
}
