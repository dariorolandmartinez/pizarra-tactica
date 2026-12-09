"use client";

import { useCallback, useEffect, useState } from "react";
import { marcador } from "@/core/partidos/estadisticas";
import {
  CRONO_PARADO,
  type Cronometro,
  type Evento,
  type Parte,
  type Partido,
} from "@/core/partidos/partido";
import { leerAjuste, guardarAjuste } from "@/storage/db";
import {
  borrarEvento,
  borrarPartido,
  cargarPartido,
  eventosDe,
  guardarEvento,
  guardarPartido,
  reemplazarEventosIA,
} from "@/storage/partidos";
import { videoDeParte } from "@/store/videosPartido";
import { Boton } from "../Boton";
import { IconoVolver } from "../iconos";
import { Modal } from "../Modal";
import { navegar } from "../rutas";
import { Pestana, fechaCorta } from "./comun";
import { AnalistaChat } from "../analista/AnalistaChat";
import { anotarDescartada } from "@/storage/vision";
import { useCambiosPartido } from "@/store/cambiosPartido";
import { AnalisisIA } from "./AnalisisIA";
import { esJugada, recortarJugadas } from "./recortarJugadas";
import { AnalisisYClips } from "./AnalisisYClips";
import { DialogoPartido } from "./DialogoPartido";
import { Estadisticas } from "./Estadisticas";
import { Etiquetar, type Fuente } from "./Etiquetar";
import { Jugadas } from "./Jugadas";

type Vista = "video" | "estadisticas" | "jugadas";

/** Un partido: etiquetar, estadísticas y jugadas. */
export function PaginaPartido({ id }: { id: string }) {
  const [partido, setPartido] = useState<Partido | null | undefined>(undefined);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [vista, setVista] = useState<Vista>("video");
  // Si solo se ha elegido el vídeo de la 2ª parte (desde «Añadir vídeo»), se empieza por ella.
  const [parte, setParte] = useState<Parte>(() =>
    !videoDeParte(id, 1) && videoDeParte(id, 2) ? 2 : 1,
  );
  const [fuente, setFuente] = useState<Fuente>("video");
  const [cronos, setCronos] = useState<[Cronometro, Cronometro]>([CRONO_PARADO, CRONO_PARADO]);
  const [ficha, setFicha] = useState(false);
  const [aBorrar, setABorrar] = useState(false);

  useEffect(() => {
    void Promise.all([
      cargarPartido(id),
      eventosDe(id),
      leerAjuste<[Cronometro, Cronometro] | null>(`crono-${id}`, null),
    ]).then(([p, ev, cr]) => {
      setPartido(p);
      setEventos(ev);
      if (cr) setCronos(cr);
    });
  }, [id]);

  const actualizarPartido = useCallback((p: Partido) => {
    setPartido(p);
    void guardarPartido(p);
  }, []);
  // Con el estado más reciente: el análisis de las dos partes llama dos veces seguidas.
  const fijarDuracion = useCallback((p: Parte, s: number) => {
    setPartido((actual) => {
      if (!actual) return actual;
      const d: [number | null, number | null] = [...actual.duracionParte];
      d[p - 1] = Math.round(s * 10) / 10;
      const nuevo = { ...actual, duracionParte: d };
      void guardarPartido(nuevo);
      return nuevo;
    });
  }, []);

  if (partido === undefined) {
    return <div className="grid h-full place-items-center text-white/60">Cargando partido…</div>;
  }
  if (partido === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-white/70">
        No se encuentra este partido.
        <Boton onClick={() => navegar({ vista: "modulo", modulo: "partidos" })}>Ver partidos</Boton>
      </div>
    );
  }

  const m = marcador(eventos);
  const anadir = (e: Evento) => {
    setEventos((xs) => [...xs, e]);
    void guardarEvento(e);
    // Marcada con el vídeo: se recorta ya su clip, para verla aunque luego no esté el vídeo.
    const v = videoDeParte(id, e.parte);
    if (fuente === "video" && v && esJugada(e)) {
      void recortarJugadas(v.archivo, id, [e], partido.duracionParte[e.parte - 1]).then(() =>
        useCambiosPartido.getState().avisar(),
      );
    }
  };
  const cambiar = (e: Evento) => {
    setEventos((xs) => xs.map((x) => (x.id === e.id ? e : x)));
    void guardarEvento(e);
  };
  const quitar = (idEvento: string) => {
    // Borrar una jugada de la IA = «esta estaba mal»: sirve para entrenarla.
    const e = eventos.find((x) => x.id === idEvento);
    if (e?.fuente === "ia") void anotarDescartada(id, e);
    setEventos((xs) => xs.filter((x) => x.id !== idEvento));
    void borrarEvento(idEvento);
  };

  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid="partido"
    >
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-3 py-3 sm:px-5">
        <header className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label="Volver a partidos"
            onClick={() => navegar({ vista: "modulo", modulo: "partidos" })}
            className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white/10"
          >
            <IconoVolver />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[22px] leading-tight font-bold">vs {partido.rival}</h1>
            <p className="text-[13px] text-white/55">
              {fechaCorta(partido.fecha)} · {partido.campo === "f7" ? "Fútbol 7" : "Fútbol 11"}
            </p>
          </div>
          <span
            className="rounded-2xl bg-white/8 px-4 py-1.5 text-[26px] font-bold tabular-nums"
            data-testid="marcador"
          >
            {m.nosotros}–{m.rival}
          </span>
          <Boton variante="fantasma" onClick={() => setFicha(true)}>
            Ficha
          </Boton>
        </header>

        <div role="tablist" className="flex gap-1 overflow-x-auto rounded-2xl bg-white/6 p-1">
          <Pestana activa={vista === "video"} onClick={() => setVista("video")}>
            Vídeo
          </Pestana>
          <Pestana activa={vista === "estadisticas"} onClick={() => setVista("estadisticas")}>
            Estadísticas
          </Pestana>
          <Pestana activa={vista === "jugadas"} onClick={() => setVista("jugadas")}>
            Jugadas y clips ({eventos.filter((e) => !e.tipo.startsWith("posesion")).length})
          </Pestana>
        </div>

        {/* Siempre montado (oculto en otras pestañas) para que el análisis siga y se vea al volver. */}
        <div className={vista === "video" ? "contents" : "hidden"}>
          <AnalisisIA
            partido={partido}
            eventos={eventos}
            alActualizarPartido={actualizarPartido}
            alVerResultados={setVista}
            alResultado={(p, nuevos, duracion) => {
              setEventos((xs) => [
                ...xs.filter((e) => !(e.fuente === "ia" && e.parte === p)),
                ...nuevos,
              ]);
              void reemplazarEventosIA(partido.id, p, nuevos);
              fijarDuracion(p, duracion);
            }}
          />
        </div>
        {vista === "video" && (
          <>
            <Etiquetar
              partido={partido}
              eventos={eventos}
              parte={parte}
              alCambiarParte={setParte}
              fuente={fuente}
              alCambiarFuente={setFuente}
              crono={cronos[parte - 1]!}
              alCambiarCrono={(c) => {
                const nuevos: [Cronometro, Cronometro] =
                  parte === 1 ? [c, cronos[1]] : [cronos[0], c];
                setCronos(nuevos);
                void guardarAjuste(`crono-${id}`, nuevos);
              }}
              alAnadir={anadir}
              alCambiar={cambiar}
              alBorrar={quitar}
              alDuracion={fijarDuracion}
            />
          </>
        )}
        {vista === "estadisticas" && (
          <>
            <Estadisticas partido={partido} eventos={eventos} />
            <AnalistaChat
              partidos={[partido]}
              eventos={eventos}
              partidoInicial={partido.id}
              conSelector={false}
              titulo="Pregunta sobre este partido"
            />
            <AnalisisYClips partido={partido} mostrar="analisis" />
          </>
        )}
        {vista === "jugadas" && (
          <>
            <Jugadas partido={partido} eventos={eventos} alBorrar={quitar} alCambiar={cambiar} />
            <AnalisisYClips partido={partido} mostrar="clips" />
          </>
        )}
      </div>

      {ficha && (
        <DialogoPartido
          titulo="Ficha del partido"
          textoAceptar="Guardar"
          inicial={partido}
          alCerrar={() => setFicha(false)}
          alAceptar={(d) => {
            actualizarPartido({ ...partido, ...d });
            setFicha(false);
          }}
          alBorrar={() => {
            setFicha(false);
            setABorrar(true);
          }}
        />
      )}
      {aBorrar && (
        <Modal titulo="¿Borrar el partido?" alCerrar={() => setABorrar(false)}>
          <p className="text-[15px] text-white/75">
            Se borran «vs {partido.rival}» y sus jugadas de este dispositivo. Los clips que ya
            guardaste se quedan en Clips.
          </p>
          <div className="flex justify-end gap-2">
            <Boton variante="fantasma" onClick={() => setABorrar(false)}>
              Cancelar
            </Boton>
            <Boton
              variante="principal"
              className="bg-red-500 text-white hover:bg-red-400"
              onClick={async () => {
                await borrarPartido(partido.id);
                navegar({ vista: "modulo", modulo: "partidos" });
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
