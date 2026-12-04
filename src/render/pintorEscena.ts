import { camaraAjustada, type DimensionesCampo } from "@/core/geometry/campo";
import type { Ficha, Posiciones } from "@/core/model/prototipo";
import { contexto2D, crearLienzo, type Lienzo } from "./lienzo";
import { COLORES, pintarCampo, pintarFicha, type Ctx2D } from "./pintores";

export interface DatosEscena {
  readonly dims: DimensionesCampo;
  readonly fichas: readonly Ficha[];
  readonly bordeM: number;
}

/** Dibuja un fotograma completo de `ancho × alto` píxeles para el instante `t` (segundos). */
export type PintorDeFotograma = (ctx: Ctx2D, t: number, ancho: number, alto: number) => void;

/**
 * Crea el pintor que usa la exportación a vídeo. El campo se pinta una sola vez en una
 * imagen en caché; en cada fotograma solo se dibujan las fichas en `posicionesEn(t)`.
 */
export function crearPintorDeFotograma(
  escena: DatosEscena,
  posicionesEn: (t: number) => Posiciones,
): PintorDeFotograma {
  let cache: { lienzo: Lienzo; ancho: number; alto: number } | null = null;
  // Primero los jugadores y el balón encima.
  const orden = [...escena.fichas].sort(
    (a, b) => Number(a.tipo === "balon") - Number(b.tipo === "balon"),
  );

  return (ctx, t, ancho, alto) => {
    const cam = camaraAjustada(ancho, alto, escena.dims, escena.bordeM);
    if (!cache || cache.ancho !== ancho || cache.alto !== alto) {
      const lienzo = crearLienzo(ancho, alto);
      const c = contexto2D(lienzo);
      c.fillStyle = COLORES.exterior;
      c.fillRect(0, 0, ancho, alto);
      c.setTransform(cam.escala, 0, 0, cam.escala, cam.x, cam.y);
      pintarCampo(c, escena.dims, cam.escala, escena.bordeM);
      cache = { lienzo, ancho, alto };
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cache.lienzo, 0, 0);

    const pos = posicionesEn(t);
    for (const f of orden) {
      const p = pos[f.id];
      if (!p) continue;
      ctx.setTransform(
        cam.escala,
        0,
        0,
        cam.escala,
        cam.x + p.x * cam.escala,
        cam.y + p.y * cam.escala,
      );
      pintarFicha(ctx, f, cam.escala);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };
}
