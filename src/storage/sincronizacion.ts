import type { Borrado, Instantanea, Registro } from "@/core/sincronizar/fusion";
import { AJUSTES_SINCRONIZADOS, bd, CLAVE_BORRADOS, marcarSincronizando } from "./db";

export { anotarBorrado } from "./db";

/**
 * Los datos de este dispositivo como instantánea (para la nube o un archivo) y aplicar una
 * instantánea ya fusionada. Los vídeos de los clips van aparte (son grandes).
 */

const aDatos = (blob: Blob) =>
  new Promise<string>((res, rej) => {
    const lector = new FileReader();
    lector.onload = () => res(String(lector.result));
    lector.onerror = () => rej(lector.error);
    lector.readAsDataURL(blob);
  });

const deDatos = async (url: string) => (await fetch(url)).blob();

export async function instantaneaLocal(ahora: number): Promise<Instantanea> {
  const b = bd();
  const [
    pizarras,
    miniaturas,
    partidos,
    eventos,
    analisis,
    carpetas,
    clips,
    ajustes,
    plantillas,
    sesiones,
  ] = await Promise.all([
    b.pizarras.toArray(),
    b.miniaturas.toArray(),
    b.partidos.toArray(),
    b.eventos.toArray(),
    b.analisis.toArray(),
    b.carpetas.toArray(),
    b.clips.toArray(),
    b.ajustes.toArray(),
    b.plantillas.toArray(),
    b.sesiones.toArray(),
  ]);
  const modificada = new Map(pizarras.map((p) => [p.id, p.modificada]));
  const minis: Registro[] = [];
  for (const m of miniaturas) {
    minis.push({ id: m.id, datos: await aDatos(m.imagen), actualizado: modificada.get(m.id) ?? 0 });
  }
  const borrados = (ajustes.find((a) => a.clave === CLAVE_BORRADOS)?.valor ?? []) as Borrado[];
  return {
    tipo: "pizarra-tactica-datos",
    version: 1,
    creada: ahora,
    tablas: {
      pizarras: pizarras as unknown as Registro[],
      miniaturas: minis,
      partidos: partidos as unknown as Registro[],
      eventos: eventos as unknown as Registro[],
      analisis: analisis as unknown as Registro[],
      carpetas: carpetas as unknown as Registro[],
      clips: clips as unknown as Registro[],
      plantillas: plantillas as unknown as Registro[],
      sesiones: sesiones as unknown as Registro[],
      ajustes: ajustes
        .filter((a) => AJUSTES_SINCRONIZADOS.test(a.clave))
        .map((a) => ({ ...a, id: a.clave }) as unknown as Registro),
    },
    borrados,
  };
}

/** Guarda en este dispositivo una instantánea fusionada (más lo borrado en otros). */
export async function aplicarInstantanea(inst: Instantanea): Promise<void> {
  const b = bd();
  const t = inst.tablas;
  const minis = await Promise.all(
    (t.miniaturas ?? []).map(async (m) => ({ id: m.id, imagen: await deDatos(String(m.datos)) })),
  );
  marcarSincronizando(true);
  try {
    await b.transaction(
      "rw",
      [
        b.pizarras,
        b.miniaturas,
        b.partidos,
        b.eventos,
        b.analisis,
        b.carpetas,
        b.clips,
        b.ajustes,
        b.plantillas,
        b.sesiones,
      ],
      async () => {
        const poner = async (
          tabla: { bulkPut: (x: never[]) => Promise<unknown> },
          filas?: readonly Registro[],
        ) => {
          if (filas?.length) await tabla.bulkPut(filas as never[]);
        };
        await poner(b.pizarras, t.pizarras);
        if (minis.length) await b.miniaturas.bulkPut(minis);
        await poner(b.partidos, t.partidos);
        await poner(b.eventos, t.eventos);
        await poner(b.analisis, t.analisis);
        await poner(b.carpetas, t.carpetas);
        await poner(b.clips, t.clips);
        await poner(b.plantillas, t.plantillas);
        await poner(b.sesiones, t.sesiones);
        const ajustes = (t.ajustes ?? []).map((a) => {
          const { id: _id, ...resto } = a;
          void _id;
          return resto as unknown as { clave: string; valor: unknown };
        });
        if (ajustes.length) await b.ajustes.bulkPut(ajustes);
        await b.ajustes.put({ clave: CLAVE_BORRADOS, valor: inst.borrados });
        // Lo borrado en otro dispositivo se borra aquí.
        const tablas: Record<string, { bulkDelete: (ids: string[]) => Promise<void> }> = {
          pizarras: b.pizarras,
          miniaturas: b.miniaturas,
          partidos: b.partidos,
          eventos: b.eventos,
          analisis: b.analisis,
          carpetas: b.carpetas,
          clips: b.clips,
          plantillas: b.plantillas,
          sesiones: b.sesiones,
        };
        for (const [tabla, destino] of Object.entries(tablas)) {
          const ids = inst.borrados.filter((x) => x.tabla === tabla).map((x) => x.id);
          if (ids.length) await destino.bulkDelete(ids);
          if (tabla === "pizarras" && ids.length) await b.miniaturas.bulkDelete(ids);
        }
        const partidosBorrados = inst.borrados
          .filter((x) => x.tabla === "partidos")
          .map((x) => x.id);
        for (const id of partidosBorrados) {
          await b.eventos.where("partidoId").equals(id).delete();
          await b.analisis.where("partidoId").equals(id).delete();
        }
      },
    );
    const clipsBorrados = inst.borrados.filter((x) => x.tabla === "clips").map((x) => x.id);
    if (clipsBorrados.length) {
      await b.videosClip.bulkDelete(clipsBorrados);
      await b.miniaturasClip.bulkDelete(clipsBorrados);
    }
  } finally {
    marcarSincronizando(false);
  }
}

/** Clips cuyo vídeo está en este dispositivo / falta aquí. */
export async function videosDeClipsLocales(): Promise<Set<string>> {
  return new Set((await bd().videosClip.toCollection().primaryKeys()) as string[]);
}

export async function videoYMiniaturaDeClip(
  id: string,
): Promise<{ video: Blob; miniatura: Blob | null } | null> {
  const b = bd();
  const [v, m] = await Promise.all([b.videosClip.get(id), b.miniaturasClip.get(id)]);
  return v ? { video: v.datos, miniatura: m?.datos ?? null } : null;
}

export async function guardarVideoDeClipSincronizado(
  id: string,
  video: Blob,
  miniatura: Blob | null,
): Promise<void> {
  const b = bd();
  await b.videosClip.put({ id, datos: video });
  if (miniatura) await b.miniaturasClip.put({ id, datos: miniatura });
}
