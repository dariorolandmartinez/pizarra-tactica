"use client";

import { useId, type ReactNode } from "react";
import { useMedia } from "@/store/media";

/**
 * Abre el selector del sistema (galería, archivos o cámara en el móvil; archivos en el portátil)
 * y muestra el vídeo o la imagen elegidos en el visor. `children` recibe la función para abrirlo.
 */
export function SelectorMedia({
  children,
  alError,
}: {
  children: (abrir: () => void) => ReactNode;
  alError?: (mensaje: string) => void;
}) {
  const id = useId();
  const abrir = () => (document.getElementById(id) as HTMLInputElement | null)?.click();
  return (
    <>
      <input
        id={id}
        type="file"
        accept="video/*,image/*"
        className="hidden"
        data-testid="entrada-media"
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          e.target.value = "";
          if (archivo && !useMedia.getState().abrir(archivo)) {
            alError?.("Ese archivo no es un vídeo ni una imagen");
          }
        }}
      />
      {children(abrir)}
    </>
  );
}
