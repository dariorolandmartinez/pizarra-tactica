import type { FotogramaVisto, RecorteJugador } from "./interpretar";

export interface VistoDeUnVideo {
  readonly duracion: number;
  readonly fotogramas: readonly FotogramaVisto[];
  readonly recortes: readonly RecorteJugador[];
}

/**
 * Une lo visto en varios vídeos seguidos de una misma parte: los tiempos pasan a ser de la parte
 * entera y el giro de la cámara sigue donde lo dejó el vídeo anterior (la cámara no se mueve de
 * sitio entre un archivo y el siguiente).
 */
export function unirLoVisto(videos: readonly VistoDeUnVideo[]): VistoDeUnVideo {
  const fotogramas: FotogramaVisto[] = [];
  const recortes: RecorteJugador[] = [];
  let desde = 0;
  let giroPrevio = 0;
  for (const v of videos) {
    let ultimoGiro = 0;
    for (const f of v.fotogramas) {
      if (f.giro !== undefined) ultimoGiro = f.giro;
      fotogramas.push({
        ...f,
        t: f.t + desde,
        ...(f.giro !== undefined ? { giro: f.giro + giroPrevio } : {}),
      });
    }
    for (const r of v.recortes) recortes.push({ ...r, t: r.t + desde });
    giroPrevio += ultimoGiro;
    desde += Math.max(0, v.duracion);
  }
  return { duracion: desde, fotogramas, recortes };
}
