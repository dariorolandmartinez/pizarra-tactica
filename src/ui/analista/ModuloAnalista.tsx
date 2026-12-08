"use client";

import { useEffect, useId, useState } from "react";
import { crearPartido, type Evento, type Parte, type Partido } from "@/core/partidos/partido";
import { guardarPartido, listarPartidos, todosLosEventos } from "@/storage/partidos";
import { tipoDeArchivo } from "@/store/media";
import { useVideosPartido } from "@/store/videosPartido";
import { Boton } from "../Boton";
import { IconoMedia } from "../iconos";
import { Modal } from "../Modal";
import { Campo, Segmentos, claseEntrada } from "../partidos/comun";
import { relojMs } from "../reloj";
import { navegar } from "../rutas";
import { AnalistaChat } from "./AnalistaChat";

const sinExtension = (nombre: string) => nombre.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");

/**
 * «Analista IA» en el menú: añadir un vídeo (clip o partido) para marcar sus jugadas y preguntar,
 * o preguntar sobre todos los partidos o uno.
 */
export function ModuloAnalista() {
  const idEntrada = useId();
  const [datos, setDatos] = useState<{ partidos: Partido[]; eventos: Evento[] } | null>(null);
  const [video, setVideo] = useState<File | null>(null);
  const [nombre, setNombre] = useState("");
  const [parte, setParte] = useState<Parte>(1);
  const [campo, setCampo] = useState<"f7" | "f11">("f7");
  const fijarVideo = useVideosPartido((s) => s.fijar);

  useEffect(() => {
    void Promise.all([listarPartidos(), todosLosEventos()]).then(([partidos, eventos]) =>
      setDatos({ partidos, eventos }),
    );
  }, []);

  const empezar = async () => {
    if (!video) return;
    const p = crearPartido({
      rival: nombre.trim() || sinExtension(video.name),
      fecha: relojMs(),
      campo,
      colorPropio: "#1d4ed8",
      colorRival: "#dc2626",
      convocatoria: [],
    });
    await guardarPartido(p);
    fijarVideo(p.id, parte, video);
    navegar({ vista: "partido", id: p.id });
  };

  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid="modulo-analista"
    >
      <div className="mx-auto flex w-full max-w-[900px] flex-col gap-4 px-3 py-4 sm:px-5">
        <header className="flex flex-wrap items-center gap-2">
          <h1 className="mr-auto hidden text-[26px] leading-tight font-bold tracking-tight md:block">
            Analista IA
          </h1>
          <input
            id={idEntrada}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f && tipoDeArchivo(f) === "video") {
                setVideo(f);
                setNombre(sinExtension(f.name));
              }
            }}
          />
          <label
            htmlFor={idEntrada}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 text-[15px] font-semibold text-slate-950 hover:bg-amber-300"
          >
            <IconoMedia />
            Añadir vídeo
          </label>
        </header>
        <p className="text-[14px] text-white/60">
          Añade un clip o el vídeo de un partido: se abre con la botonera para marcar las jugadas
          mientras lo ves (un toque cada una). Después pregúntame lo que quieras, escribiendo o con
          la voz.
        </p>
        {datos && (
          <AnalistaChat
            partidos={datos.partidos}
            eventos={datos.eventos}
            partidoInicial={null}
            conSelector={datos.partidos.length > 0}
          />
        )}
      </div>

      {video && (
        <Modal titulo="Analizar vídeo" alCerrar={() => setVideo(null)}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void empezar();
            }}
          >
            <p className="text-[14px] text-white/65">{video.name}</p>
            <Campo etiqueta="Rival o nombre del vídeo">
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                autoFocus
                className={claseEntrada}
              />
            </Campo>
            <div className="flex flex-col gap-1.5 text-[14px] text-white/75">
              ¿Qué es?
              <Segmentos
                etiqueta="¿Qué es?"
                valor={parte}
                alCambiar={setParte}
                opciones={[
                  { valor: 1, texto: "Clip, partido o 1ª parte" },
                  { valor: 2, texto: "2ª parte" },
                ]}
              />
            </div>
            <div className="flex flex-col gap-1.5 text-[14px] text-white/75">
              Campo
              <Segmentos
                etiqueta="Campo"
                valor={campo}
                alCambiar={setCampo}
                opciones={[
                  { valor: "f7", texto: "Fútbol 7" },
                  { valor: "f11", texto: "Fútbol 11" },
                ]}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Boton variante="fantasma" onClick={() => setVideo(null)}>
                Cancelar
              </Boton>
              <Boton type="submit" variante="principal">
                Empezar a analizar
              </Boton>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
