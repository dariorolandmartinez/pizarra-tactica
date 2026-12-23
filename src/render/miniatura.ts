import { orientacionEfectiva, rectVisible } from "@/core/geometry/camaraEditor";
import type { Pizarra } from "@/core/model/pizarra";
import { exportarImagen } from "./pintarPizarra";

/** Miniatura apaisada (480 px) de un ejercicio o plantilla, para las tarjetas. */
export function crearMiniatura(doc: Pizarra): Promise<Blob> {
  const o = orientacionEfectiva("auto", 16, 10, rectVisible(doc.campo, doc.vista));
  return exportarImagen(doc, o, 0, 480);
}
