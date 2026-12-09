"use client";

import { useCallback, useEffect, useState } from "react";
import type { AnalisisGuardado } from "@/core/analista/guardado";
import { textoDuracion, type Clip } from "@/core/clips/clip";
import type { Partido } from "@/core/partidos/partido";
import { analisisDe, borrarAnalisis } from "@/storage/analisis";
import {
  actualizarClip,
  borrarClip,
  carpetaPorNombre,
  clipsDePartido,
  miniaturasDeClips,
  videoDeClip,
} from "@/storage/clips";
import { useCambiosPartido } from "@/store/cambiosPartido";
import { useMedia } from "@/store/media";
import { VistaRespuesta } from "../analista/AnalistaChat";
import { Boton } from "../Boton";
import { DialogoNombre } from "../DialogoNombre";
import { MenuPuntos } from "../MenuPuntos";
import { Modal } from "../Modal";
import { descargarClip } from "../clips/descargarClip";
import { importarVideos } from "../clips/importarVideos";
import { fechaCorta } from "./comun";
import { haceCuanto } from "../fechas";
import { navegar } from "../rutas";

/** Análisis guardados y clips del partido; `mostrar` elige qué parte se enseña. */
export function AnalisisYClips({
  partido,
  mostrar = "todo",
}: {
  partido: Partido;
  mostrar?: "todo" | "analisis" | "clips";
}) {
  const media = useMedia((s) => s.media);
  const abrirClip = useMedia((s) => s.abrirClip);
  const version = useCambiosPartido((s) => s.version);
  const [analisis, setAnalisis] = useState<AnalisisGuardado[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [miniaturas, setMiniaturas] = useState<Map<string, string>>(new Map());
  const [estado, setEstado] = useState<string | null>(null);
  const [renombrar, setRenombrar] = useState<Clip | null>(null);
  const [aBorrar, setABorrar] = useState<Clip | null>(null);

  const recargar = useCallback(async () => {
    const [an, cl, mi] = await Promise.all([
      analisisDe(partido.id),
      clipsDePartido(partido.id),
      miniaturasDeClips(),
    ]);
    setAnalisis(an);
    setClips(cl);
    setMiniaturas((previas) => {
      previas.forEach((u) => URL.revokeObjectURL(u));
      return new Map(
        [...mi]
          .filter(([id]) => cl.some((c) => c.id === id))
          .map(([id, b]) => [id, URL.createObjectURL(b)]),
      );
    });
  }, [partido.id]);

  // Al cerrar el visor, o al guardar clips o análisis desde esta misma pestaña.
  useEffect(() => {
    if (media) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recargar();
  }, [media, recargar, version]);

  // Vídeos ya recortados (las jugadas que crea XbotGo): se guardan tal cual como clips del partido.
  const importar = async (archivos: File[]) => {
    const carpeta = await carpetaPorNombre(`vs ${partido.rival} · ${fechaCorta(partido.fecha)}`);
    const n = await importarVideos(
      archivos,
      { carpetaId: carpeta.id, partidoId: partido.id },
      (h, t) => setEstado(`Añadiendo vídeos… ${h} de ${t}`),
    );
    setEstado(
      n === 1
        ? "1 vídeo añadido a los clips del partido"
        : `${n} vídeos añadidos a los clips del partido`,
    );
    await recargar();
  };

  const ver = async (c: Clip) => {
    const v = await videoDeClip(c.id);
    if (v) abrirClip(c, v);
  };

  const bajar = async (c: Clip) => {
    setEstado(c.paradas.length ? "Creando vídeo con dibujos…" : null);
    try {
      const r = await descargarClip(c, true, (f) =>
        setEstado(`Creando vídeo con dibujos… ${Math.round(f * 100)} %`),
      );
      setEstado(r === "descargado" ? "Clip descargado" : null);
    } catch (e) {
      setEstado(e instanceof Error ? e.message : "No se pudo descargar el clip");
    }
  };

  return (
    <div className="flex flex-col gap-5" data-testid="analisis-y-clips">
      {mostrar !== "clips" && (
        <section className="flex flex-col gap-2">
          <h3 className="text-[15px] font-semibold">Análisis guardados ({analisis.length})</h3>
          {analisis.length === 0 ? (
            <p className="rounded-2xl bg-white/5 p-4 text-[14px] text-white/60">
              Pregunta arriba y pulsa «Guardar en el partido» debajo de una respuesta o del informe:
              se queda aquí.
            </p>
          ) : (
            analisis.map((a) => (
              <article
                key={a.id}
                className="flex flex-col gap-2.5 rounded-2xl bg-slate-900 p-3.5 ring-1 ring-white/10"
                data-testid="analisis-guardado"
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-amber-200">{a.pregunta}</p>
                    <p className="text-[12px] text-white/45">{haceCuanto(a.creado)}</p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Borrar el análisis «${a.pregunta}»`}
                    onClick={async () => {
                      await borrarAnalisis(a.id);
                      await recargar();
                    }}
                    className="grid h-10 w-10 place-items-center rounded-lg text-white/60 hover:bg-white/10"
                  >
                    ×
                  </button>
                </div>
                <VistaRespuesta
                  respuesta={a.respuesta}
                  partidos={[partido]}
                  campo={partido.campo}
                />
              </article>
            ))
          )}
        </section>
      )}

      {mostrar !== "analisis" && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <h3 className="mr-auto text-[15px] font-semibold">
              Clips del partido ({clips.length})
            </h3>
            <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-[14px] font-semibold hover:bg-white/10">
              + Añadir vídeos (XbotGo…)
              <input
                type="file"
                accept="video/*"
                multiple
                className="hidden"
                aria-label="Añadir vídeos de jugadas al partido"
                onChange={(e) => {
                  const fs = [...(e.target.files ?? [])];
                  e.target.value = "";
                  if (fs.length) void importar(fs);
                }}
              />
            </label>
            {clips.length > 0 && (
              <Boton
                variante="fantasma"
                onClick={() => navegar({ vista: "modulo", modulo: "clips" })}
              >
                Ver en Clips
              </Boton>
            )}
          </div>
          {estado && (
            <p role="status" className="text-[14px] text-emerald-300">
              {estado}
            </p>
          )}
          {clips.length === 0 ? (
            <p className="rounded-2xl bg-white/5 p-4 text-[14px] text-white/60">
              Los clips que guardes desde las jugadas de este partido (o desde el visor al pulsar
              «Ver») aparecerán aquí.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {clips.map((c) => (
                <article
                  key={c.id}
                  className="flex flex-col overflow-hidden rounded-2xl bg-white/6 ring-1 ring-white/10"
                  data-testid="clip-partido"
                >
                  <button
                    type="button"
                    onClick={() => void ver(c)}
                    aria-label={`Ver ${c.nombre}`}
                    className="relative aspect-video w-full bg-black"
                  >
                    {miniaturas.get(c.id) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={miniaturas.get(c.id)}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span className="absolute right-2 bottom-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[12px] font-semibold tabular-nums">
                      {textoDuracion(c.duracion)}
                    </span>
                  </button>
                  <div className="flex items-center gap-1 p-2.5">
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                      {c.nombre}
                    </span>
                    <Boton variante="fantasma" onClick={() => void bajar(c)}>
                      Descargar
                    </Boton>
                    <MenuPuntos
                      etiqueta={`Opciones de ${c.nombre}`}
                      opciones={[
                        { texto: "Renombrar", alPulsar: () => setRenombrar(c) },
                        { texto: "Borrar", alPulsar: () => setABorrar(c), peligro: true },
                      ]}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
      {renombrar && (
        <DialogoNombre
          titulo="Renombrar el clip"
          etiqueta="Nombre del clip"
          inicial={renombrar.nombre}
          alCerrar={() => setRenombrar(null)}
          alGuardar={async (nombre) => {
            await actualizarClip(renombrar.id, { nombre });
            setRenombrar(null);
            await recargar();
          }}
        />
      )}
      {aBorrar && (
        <Modal titulo="¿Borrar el clip?" alCerrar={() => setABorrar(null)}>
          <p className="text-[15px] text-white/75">
            «{aBorrar.nombre}» se borrará de este dispositivo (también de «Clips y patrones»).
          </p>
          <div className="flex justify-end gap-2">
            <Boton variante="fantasma" onClick={() => setABorrar(null)}>
              Cancelar
            </Boton>
            <Boton
              variante="principal"
              className="bg-red-500 text-white hover:bg-red-400 active:bg-red-400"
              onClick={async () => {
                await borrarClip(aBorrar.id);
                setABorrar(null);
                await recargar();
              }}
            >
              Borrar
            </Boton>
          </div>
        </Modal>
      )}
    </div>
  );
}
