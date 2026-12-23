"use client";

import { useCallback, useEffect, useState } from "react";
import { crearSesion, minutosTotales, textoMinutos, type Sesion } from "@/core/sesiones/sesion";
import { nuevoId } from "@/core/util/id";
import { borrarSesion, guardarSesion, listarSesiones } from "@/storage/sesiones";
import { Boton } from "../Boton";
import { MenuPuntos } from "../MenuPuntos";
import { Modal } from "../Modal";
import { claseEntrada } from "../partidos/comun";
import { navegar } from "../rutas";
import { Presentador, type Pantalla } from "../presentacion/Presentacion";
import { pantallasDeSesion } from "../presentacion/pantallasSesion";
import { cargarEjercicios } from "@/storage/db";

/** «2026-12-23» de hoy (para el campo de fecha). */
const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** Medianoche local de un «aaaa-mm-dd». */
export const deISO = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a ?? 2000, (m ?? 1) - 1, d ?? 1).getTime();
};
export const aISO = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const fechaCorta = (ms: number) =>
  new Date(ms).toLocaleDateString("es", { weekday: "short", day: "numeric", month: "short" });

/** «Sesiones»: lista de sesiones de entrenamiento y crear una nueva. */
export function ModuloSesiones() {
  const [sesiones, setSesiones] = useState<Sesion[] | null>(null);
  const [nueva, setNueva] = useState(false);
  const [aBorrar, setABorrar] = useState<Sesion | null>(null);
  const [presentar, setPresentar] = useState<{ titulo: string; pantallas: Pantalla[] } | null>(
    null,
  );

  const recargar = useCallback(async () => setSesiones(await listarSesiones()), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recargar();
  }, [recargar]);

  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid="modulo-sesiones"
    >
      <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-4 px-3 py-4 sm:px-5">
        <header className="flex flex-wrap items-center gap-2">
          <h1 className="mr-auto hidden text-[26px] leading-tight font-bold tracking-tight md:block">
            Sesiones de entrenamiento
          </h1>
          <Boton variante="principal" onClick={() => setNueva(true)}>
            + Nueva sesión
          </Boton>
        </header>
        <p className="text-[14px] text-white/60">
          Junta ejercicios de tu pizarra, pon minutos, material, reglas y consignas, y sácala en PDF
          para imprimirla o mandarla por WhatsApp.
        </p>
        {sesiones === null ? null : sesiones.length === 0 ? (
          <div className="rounded-3xl bg-white/5 p-8 text-center text-[15px] text-white/60">
            Aún no tienes sesiones. Pulsa «+ Nueva sesión».
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sesiones.map((s) => (
              <div
                key={s.id}
                className="relative flex flex-col rounded-2xl bg-white/6 ring-1 ring-white/10"
                data-testid="tarjeta-sesion"
              >
                <button
                  type="button"
                  onClick={() => navegar({ vista: "sesion", id: s.id })}
                  className="flex flex-col gap-1 rounded-2xl p-4 pr-14 text-left hover:bg-white/10"
                >
                  <span className="truncate text-[17px] font-semibold">{s.titulo}</span>
                  <span className="text-[13px] text-white/60">
                    {fechaCorta(s.fecha)}
                    {s.equipo && ` · ${s.equipo}`}
                  </span>
                  <span className="text-[13px] text-amber-200/80">
                    {s.ejercicios.length} {s.ejercicios.length === 1 ? "ejercicio" : "ejercicios"} ·{" "}
                    {textoMinutos(minutosTotales(s))}
                  </span>
                </button>
                <div className="absolute top-2 right-2">
                  <MenuPuntos
                    etiqueta={`Opciones de la sesión ${s.titulo}`}
                    opciones={[
                      {
                        texto: "Presentar",
                        alPulsar: () =>
                          void cargarEjercicios(s.ejercicios.map((e) => e.ejercicioId)).then(
                            (docs) =>
                              setPresentar({
                                titulo: s.titulo,
                                pantallas: pantallasDeSesion(s, docs),
                              }),
                          ),
                      },
                      {
                        texto: "Duplicar",
                        alPulsar: () => {
                          const ahora = Date.now();
                          void guardarSesion({
                            ...s,
                            id: nuevoId(),
                            titulo: `${s.titulo} (copia)`,
                            creada: ahora,
                            actualizado: ahora,
                          }).then(recargar);
                        },
                      },
                      { texto: "Borrar", alPulsar: () => setABorrar(s), peligro: true },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {nueva && (
        <DialogoNuevaSesion
          alCerrar={() => setNueva(false)}
          alCrear={async (datos) => {
            const s = crearSesion(datos, Date.now());
            await guardarSesion(s);
            navegar({ vista: "sesion", id: s.id });
          }}
        />
      )}
      {presentar && (
        <Presentador
          titulo={presentar.titulo}
          pantallas={presentar.pantallas}
          alSalir={() => setPresentar(null)}
        />
      )}
      {aBorrar && (
        <Modal titulo="¿Borrar la sesión?" alCerrar={() => setABorrar(null)}>
          <p className="text-[15px] text-white/75">
            Se borra «{aBorrar.titulo}». Los ejercicios de tu pizarra no se tocan.
          </p>
          <div className="flex justify-end gap-2">
            <Boton variante="fantasma" onClick={() => setABorrar(null)}>
              Cancelar
            </Boton>
            <Boton
              variante="principal"
              className="bg-red-500 text-white hover:bg-red-400 active:bg-red-400"
              onClick={async () => {
                await borrarSesion(aBorrar.id);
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

function DialogoNuevaSesion({
  alCerrar,
  alCrear,
}: {
  alCerrar: () => void;
  alCrear: (d: {
    titulo: string;
    fecha: number;
    equipo: string;
    objetivo: string;
    jugadores: number | null;
  }) => void;
}) {
  const [titulo, setTitulo] = useState("");
  const [fecha, setFecha] = useState(hoyISO);
  const [equipo, setEquipo] = useState("");
  const [objetivo, setObjetivo] = useState("");
  const [jugadores, setJugadores] = useState("");
  return (
    <Modal titulo="Nueva sesión" alCerrar={alCerrar}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(jugadores);
          alCrear({
            titulo: titulo.trim() || `Sesión del ${fechaCorta(deISO(fecha))}`,
            fecha: deISO(fecha),
            equipo: equipo.trim(),
            objetivo: objetivo.trim(),
            jugadores: Number.isFinite(n) && n > 0 ? Math.round(n) : null,
          });
        }}
      >
        <label className="flex flex-col gap-1 text-[14px] text-white/70">
          Título
          <input
            autoFocus
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Martes · salida de balón"
            className={claseEntrada}
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-[14px] text-white/70">
            Fecha
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className={claseEntrada}
            />
          </label>
          <label className="flex flex-col gap-1 text-[14px] text-white/70">
            Jugadores
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={jugadores}
              onChange={(e) => setJugadores(e.target.value)}
              className={claseEntrada}
            />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-[14px] text-white/70">
          Equipo
          <input
            value={equipo}
            onChange={(e) => setEquipo(e.target.value)}
            placeholder="Alevín A"
            className={claseEntrada}
          />
        </label>
        <label className="flex flex-col gap-1 text-[14px] text-white/70">
          Objetivo
          <textarea
            value={objetivo}
            onChange={(e) => setObjetivo(e.target.value)}
            rows={2}
            className={claseEntrada}
          />
        </label>
        <div className="flex justify-end gap-2">
          <Boton type="button" variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="principal">
            Crear sesión
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
