"use client";

import { useState } from "react";
import {
  CAMPOS,
  LIMITES_ESPACIO_LIBRE,
  TIPOS_EJERCICIO,
  esAMedida,
  type TipoCampo,
  type TipoEjercicio,
} from "@/core/model/pizarra";
import { Boton } from "../Boton";
import { Modal } from "../Modal";

export interface DatosFicha {
  tipo: TipoEjercicio;
  nombre: string;
  descripcion: string;
  campo: TipoCampo;
  medidas: { largo: number; ancho: number };
}

function Segmento<T extends string>({
  opciones,
  valor,
  alCambiar,
}: {
  opciones: ReadonlyArray<{ valor: T; etiqueta: string; detalle?: string }>;
  valor: T;
  alCambiar: (v: T) => void;
}) {
  return (
    <div className="flex gap-2">
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={valor === o.valor}
          onClick={() => alCambiar(o.valor)}
          className={`flex min-h-12 flex-1 flex-col items-center justify-center rounded-2xl px-2 text-center transition-colors ${
            valor === o.valor
              ? "bg-amber-400 text-slate-950"
              : "bg-white/8 text-white hover:bg-white/14 active:bg-white/20"
          }`}
        >
          <span className="text-[15px] font-semibold">{o.etiqueta}</span>
          {o.detalle && <span className="text-[12px] opacity-75">{o.detalle}</span>}
        </button>
      ))}
    </div>
  );
}

const ESTILO_CAMPO =
  "w-full rounded-xl bg-white/10 px-3 text-[16px] text-white outline-none select-text placeholder:text-white/40 focus:ring-2 focus:ring-amber-400";

/** Crear un ejercicio nuevo o editar los datos del actual. */
export function DialogoFicha({
  modo,
  inicial,
  alAceptar,
  alCerrar,
}: {
  modo: "crear" | "editar";
  inicial: DatosFicha;
  alAceptar: (d: DatosFicha) => void;
  alCerrar: () => void;
}) {
  const [d, setD] = useState(inicial);
  const aceptar = () => {
    alAceptar({ ...d, nombre: d.nombre.trim() });
    alCerrar();
  };
  const cambiar = (c: Partial<DatosFicha>) => setD((v) => ({ ...v, ...c }));
  return (
    <Modal
      titulo={modo === "crear" ? "Nuevo ejercicio" : "Datos del ejercicio"}
      alCerrar={alCerrar}
    >
      <Segmento
        valor={d.tipo}
        alCambiar={(tipo) => cambiar({ tipo })}
        opciones={(["entrenamiento", "tactica"] as const).map((t) => ({
          valor: t,
          etiqueta: TIPOS_EJERCICIO[t].nombre,
        }))}
      />
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-white/60">
        Nombre
        <input
          autoFocus={modo === "crear"}
          value={d.nombre}
          maxLength={80}
          placeholder={
            d.tipo === "tactica" ? "Ej.: Salida de balón 2-3-1" : "Ej.: Rondo 4 contra 2"
          }
          onChange={(e) => cambiar({ nombre: e.target.value })}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") aceptar();
          }}
          className={`${ESTILO_CAMPO} h-12 font-semibold`}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-white/60">
        Descripción
        <textarea
          value={d.descripcion}
          maxLength={2000}
          rows={4}
          placeholder="Objetivos, reglas, series y repeticiones, consignas para los jugadores…"
          onChange={(e) => cambiar({ descripcion: e.target.value })}
          onKeyDown={(e) => e.stopPropagation()}
          className={`${ESTILO_CAMPO} resize-none py-2.5 font-normal`}
        />
      </label>
      {modo === "crear" && (
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-white/60">Campo</span>
          <Segmento
            valor={d.campo}
            alCambiar={(campo) => cambiar({ campo })}
            opciones={(["f7", "f11", "libre", "cesped"] as const).map((t) => ({
              valor: t,
              etiqueta: CAMPOS[t].nombre,
              detalle:
                t === "libre"
                  ? "A medida"
                  : t === "cesped"
                    ? "Sin líneas"
                    : `${CAMPOS[t].largo} × ${CAMPOS[t].ancho} m`,
            }))}
          />
          {esAMedida(d.campo) && (
            <div className="flex gap-3">
              {(["largo", "ancho"] as const).map((k) => (
                <label key={k} className="flex flex-1 items-center gap-2 text-[13px] text-white/60">
                  {k === "largo" ? "Largo" : "Ancho"}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={LIMITES_ESPACIO_LIBRE.min}
                    max={LIMITES_ESPACIO_LIBRE.max}
                    value={d.medidas[k]}
                    onChange={(e) =>
                      cambiar({ medidas: { ...d.medidas, [k]: Number(e.target.value) } })
                    }
                    onKeyDown={(e) => e.stopPropagation()}
                    className={`${ESTILO_CAMPO} h-11 font-semibold`}
                  />
                  m
                </label>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Boton variante="fantasma" onClick={alCerrar}>
          Cancelar
        </Boton>
        <Boton variante="principal" onClick={aceptar}>
          {modo === "crear" ? "Crear y empezar" : "Guardar"}
        </Boton>
      </div>
    </Modal>
  );
}
