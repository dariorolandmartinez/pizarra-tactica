import { aPixeles, type Anotacion, type Rect } from "@/core/geometry/anotaciones";
import type { Ctx2D } from "./pintores";
import { pintarDibujo, pintarFlecha, pintarZona } from "./pintoresPizarra";

/** Dibuja una anotación (del visor o de un clip) en píxeles: pantalla, captura o vídeo. */
export function pintarAnotacion(ctx: Ctx2D, a: Anotacion, r: Rect, factor: number): void {
  if (a.tipo === "lapiz") {
    pintarDibujo(
      ctx,
      { puntos: a.puntos.map((p) => aPixeles(r, p)), color: a.color, grosor: 1.2 },
      factor,
      1,
    );
    return;
  }
  const d = aPixeles(r, a.desde);
  const h = aPixeles(r, a.hasta);
  if (a.tipo === "flecha" || a.tipo === "flechaDiscontinua") {
    pintarFlecha(
      ctx,
      { tipo: a.tipo === "flecha" ? "pase" : "desmarque", desde: d, hasta: h, color: a.color },
      factor,
      1,
    );
    return;
  }
  ctx.save();
  ctx.translate((d.x + h.x) / 2, (d.y + h.y) / 2);
  pintarZona(
    ctx,
    {
      forma: a.tipo === "circulo" ? "elipse" : "rect",
      ancho: Math.abs(h.x - d.x),
      alto: Math.abs(h.y - d.y),
      color: a.color,
      discontinua: false,
      relleno: false,
    },
    factor,
    1,
  );
  ctx.restore();
}
