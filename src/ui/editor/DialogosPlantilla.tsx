"use client";

import { useEffect, useState } from "react";
import {
  jugadaDesde,
  recetaSistema,
  sistemaDesde,
  type Plantilla,
  type TipoPlantilla,
} from "@/core/model/plantillas";
import { crearMiniatura } from "@/render/miniatura";
import { guardarPlantilla, listarPlantillas } from "@/storage/plantillas";
import { usePizarra } from "@/store/pizarra";
import { Boton } from "../Boton";
import { Modal } from "../Modal";
import { claseEntrada } from "../partidos/comun";

/** «Guardar como plantilla»: un sistema (la colocación de este paso) o la jugada entera. */
export function DialogoGuardarPlantilla({
  alCerrar,
  alGuardada,
}: {
  alCerrar: () => void;
  alGuardada: (texto: string) => void;
}) {
  const doc = usePizarra((s) => s.doc);
  const paso = usePizarra((s) => s.pasoActual);
  const [nombre, setNombre] = useState(doc.nombre);
  const [tipo, setTipo] = useState<TipoPlantilla>("sistema");
  const opciones: { valor: TipoPlantilla; titulo: string; texto: string }[] = [
    {
      valor: "sistema",
      titulo: "Sistema",
      texto: `La colocación del paso ${paso + 1} (jugadores, porteros, balón y material). Se añade a cualquier ejercicio.`,
    },
    {
      valor: "jugada",
      titulo: "Jugada",
      texto:
        "El ejercicio entero, con sus pasos, flechas y zonas. Sirve para crear ejercicios nuevos.",
    },
  ];
  return (
    <Modal titulo="Guardar como plantilla" alCerrar={alCerrar}>
      <form
        className="flex flex-col gap-3"
        data-testid="dialogo-guardar-plantilla"
        onSubmit={(e) => {
          e.preventDefault();
          const ahora = Date.now();
          const p =
            tipo === "sistema"
              ? sistemaDesde(doc, paso, nombre, ahora)
              : jugadaDesde(doc, nombre, ahora);
          void guardarPlantilla(p).then(() =>
            alGuardada(
              `${tipo === "sistema" ? "Sistema" : "Jugada"} «${p.nombre}» guardado en Plantillas`,
            ),
          );
        }}
      >
        <label className="flex flex-col gap-1 text-[14px] text-white/70">
          Nombre
          <input
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={claseEntrada}
          />
        </label>
        <div role="radiogroup" aria-label="Tipo de plantilla" className="flex flex-col gap-2">
          {opciones.map((o) => (
            <button
              key={o.valor}
              type="button"
              role="radio"
              aria-checked={tipo === o.valor}
              onClick={() => setTipo(o.valor)}
              className={`flex flex-col gap-0.5 rounded-xl p-3 text-left ring-1 ${
                tipo === o.valor ? "bg-amber-400/15 ring-amber-300/60" : "bg-white/5 ring-white/10"
              }`}
            >
              <span className="text-[15px] font-semibold">{o.titulo}</span>
              <span className="text-[13px] text-white/65">{o.texto}</span>
            </button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Boton type="button" variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="principal">
            Guardar
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

/** «Añadir un sistema»: elige uno de los guardados y se añade de una vez (se deshace entero). */
export function DialogoAnadirSistema({
  alCerrar,
  alAnadido,
}: {
  alCerrar: () => void;
  alAnadido: (texto: string) => void;
}) {
  const [sistemas, setSistemas] = useState<Plantilla[] | null>(null);
  const [minis, setMinis] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    let vivo = true;
    const urls: string[] = [];
    void listarPlantillas("sistema").then(async (lista) => {
      if (!vivo) return;
      setSistemas(lista);
      const m = new Map<string, string>();
      for (const p of lista) {
        const b = await crearMiniatura(p.datos).catch(() => null);
        if (b) {
          const u = URL.createObjectURL(b);
          urls.push(u);
          m.set(p.id, u);
        }
      }
      if (vivo) setMinis(m);
    });
    return () => {
      vivo = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);
  const anadir = (p: Plantilla) => {
    const s = usePizarra.getState();
    const { receta } = recetaSistema(s.doc, p);
    s.aplicar(receta, null);
    alAnadido(`Sistema «${p.nombre}» añadido`);
  };
  return (
    <Modal titulo="Añadir un sistema" alCerrar={alCerrar}>
      {sistemas === null ? (
        <p className="text-white/60">Cargando…</p>
      ) : sistemas.length === 0 ? (
        <p className="text-[15px] text-white/70">
          Aún no tienes sistemas guardados. Coloca uno y guárdalo con menú ⋯ → «Guardar como
          plantilla» → Sistema.
        </p>
      ) : (
        <div
          className="grid max-h-[60dvh] grid-cols-2 gap-2 overflow-y-auto"
          data-testid="lista-sistemas"
        >
          {sistemas.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => anadir(p)}
              aria-label={`Añadir ${p.nombre}`}
              className="flex flex-col overflow-hidden rounded-xl bg-white/6 text-left ring-1 ring-white/10 hover:bg-white/10"
            >
              <span className="aspect-[16/10] w-full bg-slate-950">
                {minis.get(p.id) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={minis.get(p.id)} alt="" className="h-full w-full object-contain" />
                )}
              </span>
              <span className="truncate px-2 py-1.5 text-[14px] font-semibold">{p.nombre}</span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
