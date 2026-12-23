import { orientacionEfectiva, rectVisible } from "@/core/geometry/camaraEditor";
import type { ImagenPdf } from "@/core/pdf/pdf";
import type { Pizarra } from "@/core/model/pizarra";
import { pdfDeSesion } from "@/core/sesiones/pdfSesion";
import { conteoNecesario, textoConteo, type Sesion } from "@/core/sesiones/sesion";
import { aNombreDeArchivo, compartir, descargar, puedeCompartir } from "@/export/guardar";
import { exportarImagen } from "@/render/pintarPizarra";

/** El dibujo de un ejercicio (paso 1, apaisado) como JPEG para el PDF. */
async function dibujoJpeg(doc: Pizarra): Promise<ImagenPdf> {
  const o = orientacionEfectiva("auto", 16, 10, rectVisible(doc.campo, doc.vista));
  const png = await exportarImagen(doc, o, 0, 1400);
  const bmp = await createImageBitmap(png);
  const lienzo = document.createElement("canvas");
  lienzo.width = bmp.width;
  lienzo.height = bmp.height;
  const ctx = lienzo.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(bmp, 0, 0);
  const jpg = await new Promise<Blob>((res, rej) =>
    lienzo.toBlob((b) => (b ? res(b) : rej(new Error("Sin imagen"))), "image/jpeg", 0.86),
  );
  return {
    datos: new Uint8Array(await jpg.arrayBuffer()),
    ancho: lienzo.width,
    alto: lienzo.height,
  };
}

/**
 * Hace el PDF de la sesión y lo comparte (móvil: WhatsApp…) o lo descarga (PC). `docs` son los
 * ejercicios en el mismo orden que en la sesión (null si ya no existe).
 */
export async function sacarPdf(
  s: Sesion,
  docs: readonly (Pizarra | null)[],
): Promise<string | null> {
  const ejercicios = [];
  for (const [i, e] of s.ejercicios.entries()) {
    const doc = docs[i] ?? null;
    ejercicios.push({
      ...e,
      nombre: doc?.nombre ?? "(ejercicio borrado)",
      descripcion: doc?.descripcion ?? "",
      imagen: doc ? await dibujoJpeg(doc).catch(() => null) : null,
    });
  }
  const material = textoConteo(conteoNecesario(docs.filter((d): d is Pizarra => !!d)));
  const bytes = pdfDeSesion(s, ejercicios, material);
  const nombre = `sesion-${aNombreDeArchivo(s.titulo, "entrenamiento")}.pdf`;
  const archivo = new File([bytes as BlobPart], nombre, { type: "application/pdf" });
  if (window.matchMedia("(pointer: coarse)").matches && puedeCompartir(archivo)) {
    await compartir(archivo).catch(() => "cancelado");
    return null;
  }
  descargar(archivo, nombre);
  return `PDF guardado: «${nombre}». Ábrelo para imprimirlo o mándalo por WhatsApp.`;
}
