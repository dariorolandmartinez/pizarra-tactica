"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ejercicioDesdeJugada, type Plantilla } from "@/core/model/plantillas";
import { crearMiniatura } from "@/render/miniatura";
import { guardarEjercicio, guardarMiniatura } from "@/storage/db";
import { borrarPlantilla, listarPlantillas, renombrarPlantilla } from "@/storage/plantillas";
import { Boton } from "../Boton";
import { DialogoNombre } from "../DialogoNombre";
import { MenuPuntos } from "../MenuPuntos";
import { Modal } from "../Modal";
import { navegar } from "../rutas";

const NOMBRE_TIPO = { sistema: "Sistema", jugada: "Jugada" } as const;

/** Pestaña «Plantillas» de Mis ejercicios: sistemas y jugadas guardados para reutilizar. */
export function Plantillas({ alCambiar }: { alCambiar?: () => void }) {
  const [plantillas, setPlantillas] = useState<Plantilla[] | null>(null);
  const [minis, setMinis] = useState<Map<string, string>>(new Map());
  const [renombrar, setRenombrar] = useState<Plantilla | null>(null);
  const [aBorrar, setABorrar] = useState<Plantilla | null>(null);
  // En una referencia: si cambia en cada pintado no debe volver a cargar la lista.
  const avisar = useRef(alCambiar);
  useEffect(() => {
    avisar.current = alCambiar;
  });

  const recargar = useCallback(async () => {
    const lista = await listarPlantillas();
    setPlantillas(lista);
    avisar.current?.();
    const nuevas = new Map<string, string>();
    for (const p of lista) {
      const b = await crearMiniatura(p.datos).catch(() => null);
      if (b) nuevas.set(p.id, URL.createObjectURL(b));
    }
    setMinis((previas) => {
      previas.forEach((u) => URL.revokeObjectURL(u));
      return nuevas;
    });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recargar();
  }, [recargar]);

  const crearEjercicio = async (p: Plantilla) => {
    const doc = ejercicioDesdeJugada(p);
    await guardarEjercicio(doc);
    const mini = await crearMiniatura(doc).catch(() => null);
    if (mini) await guardarMiniatura(doc.id, mini);
    navegar({ vista: "ejercicio", id: doc.id });
  };

  if (plantillas === null) return <p className="py-16 text-center text-white/60">Cargando…</p>;
  if (plantillas.length === 0) {
    return (
      <section
        className="flex flex-col items-center gap-3 rounded-3xl bg-white/5 px-6 py-12 text-center"
        data-testid="plantillas-vacio"
      >
        <h2 className="text-[20px] font-semibold">Aún no tienes plantillas</h2>
        <p className="max-w-md text-white/65">
          Dentro de un ejercicio, menú ⋯ → «Guardar como plantilla». Un <b>sistema</b> guarda la
          colocación para añadirla a otros ejercicios; una <b>jugada</b> guarda el ejercicio entero
          para crear otros a partir de él.
        </p>
      </section>
    );
  }
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {plantillas.map((p) => (
          <article
            key={p.id}
            className="flex flex-col overflow-hidden rounded-2xl bg-white/6 ring-1 ring-white/10"
            data-testid="tarjeta-plantilla"
          >
            <div className="aspect-[16/10] w-full bg-slate-950">
              {minis.get(p.id) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={minis.get(p.id)} alt="" className="h-full w-full object-contain" />
              )}
            </div>
            <div className="flex items-center gap-2 p-3">
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[16px] font-semibold">{p.nombre}</h3>
                <p className="text-[12px] text-white/55">
                  {NOMBRE_TIPO[p.tipo]} · {p.datos.elementos.length}{" "}
                  {p.datos.elementos.length === 1 ? "objeto" : "objetos"}
                  {p.tipo === "jugada" &&
                    ` · ${p.datos.pasos.length} ${p.datos.pasos.length === 1 ? "paso" : "pasos"}`}
                </p>
              </div>
              <MenuPuntos
                etiqueta={`Opciones de la plantilla ${p.nombre}`}
                opciones={[
                  { texto: "Renombrar", alPulsar: () => setRenombrar(p) },
                  { texto: "Borrar", alPulsar: () => setABorrar(p), peligro: true },
                ]}
              />
            </div>
            <div className="px-3 pb-3">
              <Boton variante="principal" onClick={() => void crearEjercicio(p)}>
                Crear ejercicio
              </Boton>
              {p.tipo === "sistema" && (
                <p className="pt-2 text-[12px] text-white/50">
                  También lo añades a cualquier ejercicio: menú ⋯ → «Añadir un sistema».
                </p>
              )}
            </div>
          </article>
        ))}
      </div>
      {renombrar && (
        <DialogoNombre
          titulo="Renombrar la plantilla"
          etiqueta="Nombre"
          inicial={renombrar.nombre}
          alCerrar={() => setRenombrar(null)}
          alGuardar={async (nombre) => {
            await renombrarPlantilla(renombrar.id, nombre);
            setRenombrar(null);
            await recargar();
          }}
        />
      )}
      {aBorrar && (
        <Modal titulo="¿Borrar la plantilla?" alCerrar={() => setABorrar(null)}>
          <p className="text-[15px] text-white/75">
            Se borra «{aBorrar.nombre}». Los ejercicios que creaste con ella no se tocan.
          </p>
          <div className="flex justify-end gap-2">
            <Boton variante="fantasma" onClick={() => setABorrar(null)}>
              Cancelar
            </Boton>
            <Boton
              variante="principal"
              className="bg-red-500 text-white hover:bg-red-400 active:bg-red-400"
              onClick={async () => {
                await borrarPlantilla(aBorrar.id);
                setABorrar(null);
                await recargar();
              }}
            >
              Borrar
            </Boton>
          </div>
        </Modal>
      )}
    </>
  );
}
