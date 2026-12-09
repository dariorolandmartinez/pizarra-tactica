"use client";

import { useEffect, useState } from "react";
import { marcador } from "@/core/partidos/estadisticas";
import { crearPartido, type Evento, type Partido } from "@/core/partidos/partido";
import { todosLosAnalisis } from "@/storage/analisis";
import { listarClips } from "@/storage/clips";
import {
  borrarPartido,
  borrarTodosLosPartidos,
  guardarPartido,
  listarPartidos,
  todosLosEventos,
} from "@/storage/partidos";
import { leerMemoria, unirMemoria } from "@/core/vision/memoria";
import { descargar } from "@/export/guardar";
import { cargarMemoria, memoriaActual } from "@/storage/vision";
import { Boton } from "../Boton";
import { DialogoNombre } from "../DialogoNombre";
import { MenuPuntos } from "../MenuPuntos";
import { Modal } from "../Modal";
import { relojMs } from "../reloj";
import { navegar } from "../rutas";
import { fechaCorta } from "./comun";
import { DialogoPartido } from "./DialogoPartido";

/** «Partidos y estadísticas»: lista de partidos y crear uno nuevo. */
export function ModuloPartidos() {
  const [partidos, setPartidos] = useState<Partido[] | null>(null);
  const [eventos, setEventos] = useState<Evento[]>([]);
  const [cuentas, setCuentas] = useState<{
    analisis: Map<string, number>;
    clips: Map<string, number>;
  }>({ analisis: new Map(), clips: new Map() });
  /** Fecha (ms) con la que se abre el formulario de partido nuevo, o null si está cerrado. */
  const [nuevo, setNuevo] = useState<number | null>(null);
  /** Partido que se va a borrar, «todos» para empezar de cero, o null. */
  const [aBorrar, setABorrar] = useState<Partido | "todos" | null>(null);
  const [renombrar, setRenombrar] = useState<Partido | null>(null);
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    void Promise.all([listarPartidos(), todosLosEventos(), todosLosAnalisis(), listarClips()]).then(
      ([ps, ev, an, cl]) => {
        setPartidos(ps);
        setEventos(ev);
        const contar = (ids: (string | undefined)[]) => {
          const m = new Map<string, number>();
          for (const id of ids) if (id) m.set(id, (m.get(id) ?? 0) + 1);
          return m;
        };
        setCuentas({
          analisis: contar(an.map((a) => a.partidoId)),
          clips: contar(cl.map((c) => c.partidoId)),
        });
      },
    );
  }, [recarga]);

  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid="modulo-partidos"
    >
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-3 py-4 sm:px-5">
        <header className="flex flex-wrap items-center gap-2">
          <h1 className="mr-auto hidden text-[26px] leading-tight font-bold tracking-tight md:block">
            Partidos y estadísticas
          </h1>
          <Boton variante="principal" onClick={() => setNuevo(relojMs())}>
            + Nuevo partido
          </Boton>
        </header>
        <MemoriaIAArchivo />
        <p className="text-[14px] text-white/60">
          Crea el partido, etiqueta las jugadas con la botonera (viendo el vídeo de cada parte o en
          directo durante el partido) y la app calcula las estadísticas y te prepara los clips.
        </p>

        {partidos && partidos.length === 0 && (
          <div className="rounded-3xl bg-white/5 p-8 text-center text-[15px] text-white/60">
            Aún no tienes partidos. Pulsa «+ Nuevo partido».
          </div>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {partidos?.map((p) => {
            const m = marcador(eventos.filter((e) => e.partidoId === p.id));
            const n = eventos.filter((e) => e.partidoId === p.id).length;
            return (
              <div
                key={p.id}
                className="flex flex-col rounded-2xl bg-white/6 ring-1 ring-white/10"
                data-testid="tarjeta-partido"
              >
                <button
                  type="button"
                  onClick={() => navegar({ vista: "partido", id: p.id })}
                  className="flex flex-col gap-2 rounded-2xl p-4 pb-1 text-left hover:bg-white/10"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-4 w-4 rounded-full ring-1 ring-white/30"
                      style={{ background: p.colorPropio }}
                    />
                    <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">
                      vs {p.rival}
                    </span>
                    <span className="text-[20px] font-bold tabular-nums">
                      {m.nosotros}–{m.rival}
                    </span>
                  </div>
                  <p className="text-[13px] text-white/55">
                    {fechaCorta(p.fecha)} · {p.campo === "f7" ? "Fútbol 7" : "Fútbol 11"} · {n}{" "}
                    {n === 1 ? "jugada" : "jugadas"}
                  </p>
                  {(cuentas.analisis.get(p.id) || cuentas.clips.get(p.id)) && (
                    <p className="text-[13px] text-amber-200/80">
                      {cuentas.analisis.get(p.id) ?? 0}{" "}
                      {(cuentas.analisis.get(p.id) ?? 0) === 1
                        ? "análisis guardado"
                        : "análisis guardados"}{" "}
                      · {cuentas.clips.get(p.id) ?? 0}{" "}
                      {(cuentas.clips.get(p.id) ?? 0) === 1 ? "clip" : "clips"}
                    </p>
                  )}
                </button>
                <div className="flex justify-end px-2 pb-2">
                  <MenuPuntos
                    etiqueta={`Opciones del partido contra ${p.rival}`}
                    opciones={[
                      { texto: "Renombrar", alPulsar: () => setRenombrar(p) },
                      { texto: "Borrar", alPulsar: () => setABorrar(p), peligro: true },
                    ]}
                  />
                </div>
              </div>
            );
          })}
        </div>
        {partidos && partidos.length > 0 && (
          <div className="flex justify-center pt-2">
            <Boton variante="fantasma" className="text-red-200" onClick={() => setABorrar("todos")}>
              Borrar todos los partidos
            </Boton>
          </div>
        )}
      </div>
      {renombrar && (
        <DialogoNombre
          titulo="Renombrar el partido"
          etiqueta="Nombre del rival"
          inicial={renombrar.rival}
          alCerrar={() => setRenombrar(null)}
          alGuardar={async (rival) => {
            await guardarPartido({ ...renombrar, rival });
            setRenombrar(null);
            setRecarga((n) => n + 1);
          }}
        />
      )}
      {aBorrar && (
        <Modal
          titulo={aBorrar === "todos" ? "¿Borrar todos los partidos?" : "¿Borrar el partido?"}
          alCerrar={() => setABorrar(null)}
        >
          <p className="text-[15px] text-white/75">
            {aBorrar === "todos"
              ? `Se ${partidos?.length === 1 ? "borra el partido" : `borran los ${partidos?.length ?? 0} partidos`} con sus jugadas, estadísticas y análisis, para empezar de cero.`
              : `Se borra el partido contra ${aBorrar.rival} con sus jugadas, estadísticas y análisis.`}{" "}
            Los clips que guardaste siguen en «Clips y patrones». No se puede deshacer (si usas la
            cuenta de Google, se borra también en tus otros dispositivos al sincronizar).
          </p>
          <div className="flex justify-end gap-2">
            <Boton variante="fantasma" onClick={() => setABorrar(null)}>
              Cancelar
            </Boton>
            <Boton
              variante="principal"
              className="bg-red-500 text-white hover:bg-red-400 active:bg-red-400"
              onClick={async () => {
                if (aBorrar === "todos") await borrarTodosLosPartidos();
                else await borrarPartido(aBorrar.id);
                setABorrar(null);
                setRecarga((n) => n + 1);
              }}
            >
              Borrar
            </Boton>
          </div>
        </Modal>
      )}
      {nuevo !== null && (
        <DialogoPartido
          titulo="Nuevo partido"
          textoAceptar="Crear y empezar"
          inicial={{
            rival: "",
            fecha: nuevo,
            campo: "f7",
            colorPropio: "#1d4ed8",
            colorRival: "#dc2626",
            convocatoria: [],
          }}
          alCerrar={() => setNuevo(null)}
          alAceptar={async (d) => {
            const p = crearPartido(d);
            await guardarPartido(p);
            navegar({ vista: "partido", id: p.id });
          }}
        />
      )}
    </div>
  );
}

/**
 * Guardar en un archivo lo que la IA ha aprendido (equipos por camisetas y ajustes entrenados) y
 * cargarlo en otro equipo, para no perderlo.
 */
export function MemoriaIAArchivo() {
  const [aviso, setAviso] = useState<string | null>(null);
  const guardar = async () => {
    const m = await memoriaActual(relojMs());
    const blob = new Blob([JSON.stringify(m, null, 1)], { type: "application/json" });
    descargar(blob, `memoria-ia-${new Date(m.creada).toISOString().slice(0, 10)}.json`);
    setAviso("Memoria de la IA guardada en un archivo.");
  };
  const cargar = async (f: File) => {
    const leida = leerMemoria(await f.text());
    if (!leida) {
      setAviso("Ese archivo no es una memoria de la IA.");
      return;
    }
    const actual = await memoriaActual(relojMs());
    await cargarMemoria(unirMemoria(actual, leida));
    setAviso("Memoria cargada: la IA ya sabe lo que aprendió en el otro equipo.");
  };
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/5 p-3 text-[13px] text-white/70"
      data-testid="memoria-ia"
    >
      <span className="mr-auto">
        <b className="text-white/90">Memoria de la IA:</b> lo que le has enseñado. Guárdala para no
        perderla o pasarla a otro dispositivo.
      </span>
      <Boton variante="fantasma" onClick={() => void guardar()}>
        Guardar en archivo
      </Boton>
      <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-3 font-semibold hover:bg-white/10">
        Cargar archivo
        <input
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label="Cargar memoria de la IA"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void cargar(f);
          }}
        />
      </label>
      {aviso && (
        <p role="status" className="w-full text-emerald-300">
          {aviso}
        </p>
      )}
    </div>
  );
}
