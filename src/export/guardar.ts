function dosCifras(n: number): string {
  return String(n).padStart(2, "0");
}

/** Texto apto para un nombre de archivo: «Rondo 4×2 (fútbol 7)» → «rondo-4x2-futbol-7». */
export function aNombreDeArchivo(texto: string, defecto = "pizarra"): string {
  const limpio = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/×/g, "x")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return limpio || defecto;
}

/** Nombre de archivo con fecha y hora locales, p. ej. pizarra-prototipo-20261204-183000.mp4 */
export function nombreArchivo(
  fecha: Date,
  extension: string,
  prefijo = "pizarra-prototipo",
): string {
  const d = `${fecha.getFullYear()}${dosCifras(fecha.getMonth() + 1)}${dosCifras(fecha.getDate())}`;
  const h = `${dosCifras(fecha.getHours())}${dosCifras(fecha.getMinutes())}${dosCifras(fecha.getSeconds())}`;
  return `${prefijo}-${d}-${h}.${extension}`;
}

/** Descarga directa (Android y portátil la guardan en Descargas). */
export function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function puedeCompartir(archivo: File): boolean {
  return typeof navigator !== "undefined" && typeof navigator.canShare === "function"
    ? navigator.canShare({ files: [archivo] })
    : false;
}

/** Menú nativo de compartir (Galería, WhatsApp…). Debe llamarse desde un toque del usuario. */
export async function compartir(archivo: File): Promise<"compartido" | "cancelado"> {
  try {
    await navigator.share({ files: [archivo], title: archivo.name });
    return "compartido";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "cancelado";
    throw e;
  }
}

/** Mantiene la pantalla encendida mientras dura la exportación, si el navegador lo permite. */
export async function mantenerPantallaEncendida(): Promise<() => void> {
  try {
    if (typeof navigator !== "undefined" && "wakeLock" in navigator) {
      const lock = await navigator.wakeLock.request("screen");
      return () => {
        void lock.release().catch(() => undefined);
      };
    }
  } catch {
    // Sin Wake Lock (p. ej. batería baja o permiso denegado): seguimos igual.
  }
  return () => undefined;
}
