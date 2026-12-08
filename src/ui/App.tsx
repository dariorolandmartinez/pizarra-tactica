"use client";

import { VisorMedia } from "./analisis/VisorMedia";
import Biblioteca from "./biblioteca/Biblioteca";
import EditorApp from "./editor/EditorApp";
import { useRuta } from "./rutas";

/** Raíz de la app: biblioteca de ejercicios o editor de uno concreto, y el visor de vídeo. */
export default function App() {
  const ruta = useRuta();
  return (
    <>
      {ruta.vista === "ejercicio" ? <EditorApp key={ruta.id} id={ruta.id} /> : <Biblioteca />}
      <VisorMedia />
    </>
  );
}
