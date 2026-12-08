"use client";

import { useState, type ReactNode } from "react";
import { cambiarCampo, cambiarOrientacion, cambiarVista } from "@/core/model/operaciones";
import {
  CAMPOS,
  LIMITES_ESPACIO_LIBRE,
  crearCampo,
  esAMedida,
  type Orientacion,
  type TipoCampo,
  type Vista,
} from "@/core/model/pizarra";
import { usePizarra, ZOOM_INICIAL } from "@/store/pizarra";
import { Boton } from "../Boton";
import { Modal } from "../Modal";

function Opcion({
  activo,
  titulo,
  detalle,
  onClick,
}: {
  activo: boolean;
  titulo: string;
  detalle?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`flex min-h-14 flex-1 flex-col items-center justify-center rounded-2xl px-3 py-2 text-center transition-colors ${
        activo
          ? "bg-amber-400 text-slate-950"
          : "bg-white/8 text-white hover:bg-white/14 active:bg-white/20"
      }`}
    >
      <span className="text-[15px] font-semibold">{titulo}</span>
      {detalle && <span className="text-[12px] opacity-75">{detalle}</span>}
    </button>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[13px] font-semibold text-white/60">{titulo}</h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

function NumeroMetros({
  etiqueta,
  valor,
  alCambiar,
}: {
  etiqueta: string;
  valor: number;
  alCambiar: (v: number) => void;
}) {
  return (
    <label className="flex flex-1 flex-col gap-1 text-[13px] text-white/60">
      {etiqueta}
      <span className="flex items-center gap-2">
        <input
          type="number"
          inputMode="numeric"
          min={LIMITES_ESPACIO_LIBRE.min}
          max={LIMITES_ESPACIO_LIBRE.max}
          value={valor}
          onChange={(e) => alCambiar(Number(e.target.value))}
          onKeyDown={(e) => e.stopPropagation()}
          className="h-11 w-full rounded-xl bg-white/10 px-3 text-[16px] font-semibold text-white outline-none select-text focus:ring-2 focus:ring-amber-400"
        />
        <span className="text-white/60">m</span>
      </span>
    </label>
  );
}

export function SelectorCampo({ alCerrar }: { alCerrar: () => void }) {
  const doc = usePizarra((s) => s.doc);
  const aplicar = usePizarra((s) => s.aplicar);
  const fijarZoom = usePizarra((s) => s.fijarZoom);
  const [libre, setLibre] = useState(() =>
    esAMedida(doc.campo.tipo)
      ? { largo: doc.campo.largo, ancho: doc.campo.ancho }
      : { largo: CAMPOS.libre.largo, ancho: CAMPOS.libre.ancho },
  );

  const elegirTipo = (tipo: TipoCampo) => {
    // Al cambiar de tipo, las medidas de ese tipo; «Aplicar» usa las que se han escrito.
    const medidas = !esAMedida(tipo)
      ? undefined
      : tipo === doc.campo.tipo
        ? libre
        : { largo: CAMPOS[tipo].largo, ancho: CAMPOS[tipo].ancho };
    if (medidas) setLibre(medidas);
    aplicar(cambiarCampo(crearCampo(tipo, medidas)));
    fijarZoom(ZOOM_INICIAL);
  };
  const elegirVista = (v: Vista) => {
    aplicar(cambiarVista(v));
    fijarZoom(ZOOM_INICIAL);
  };
  const elegirOrientacion = (o: Orientacion) => {
    aplicar(cambiarOrientacion(o));
    fijarZoom(ZOOM_INICIAL);
  };

  return (
    <Modal titulo="Campo" alCerrar={alCerrar}>
      <Grupo titulo="Tipo de campo">
        {(["f11", "f7", "libre", "cesped"] as const).map((t) => (
          <Opcion
            key={t}
            activo={doc.campo.tipo === t}
            titulo={CAMPOS[t].nombre}
            detalle={
              t === "libre"
                ? "Medidas a tu gusto"
                : t === "cesped"
                  ? "Sin líneas, a tu gusto"
                  : `${CAMPOS[t].largo} × ${CAMPOS[t].ancho} m`
            }
            onClick={() => elegirTipo(t)}
          />
        ))}
      </Grupo>

      {esAMedida(doc.campo.tipo) && (
        <div className="flex items-end gap-3">
          <NumeroMetros
            etiqueta="Largo"
            valor={libre.largo}
            alCambiar={(largo) => setLibre((v) => ({ ...v, largo }))}
          />
          <NumeroMetros
            etiqueta="Ancho"
            valor={libre.ancho}
            alCambiar={(ancho) => setLibre((v) => ({ ...v, ancho }))}
          />
          <Boton variante="principal" onClick={() => elegirTipo(doc.campo.tipo)}>
            Aplicar
          </Boton>
        </div>
      )}

      <Grupo titulo="Vista">
        <Opcion
          activo={doc.vista === "completo"}
          titulo="Campo completo"
          onClick={() => elegirVista("completo")}
        />
        <Opcion
          activo={doc.vista === "medio"}
          titulo="Medio campo"
          onClick={() => elegirVista("medio")}
        />
      </Grupo>

      <Grupo titulo="Orientación">
        <Opcion
          activo={doc.orientacion === "auto"}
          titulo="Automática"
          detalle="Según la pantalla"
          onClick={() => elegirOrientacion("auto")}
        />
        <Opcion
          activo={doc.orientacion === "horizontal"}
          titulo="Horizontal"
          onClick={() => elegirOrientacion("horizontal")}
        />
        <Opcion
          activo={doc.orientacion === "vertical"}
          titulo="Vertical"
          onClick={() => elegirOrientacion("vertical")}
        />
      </Grupo>

      <p className="text-[13px] text-white/55">
        Al cambiar de campo, lo que ya has colocado se adapta en proporción. Cambiar de vista u
        orientación no mueve nada. Todo se puede deshacer.
      </p>
      <div className="flex justify-end">
        <Boton variante="principal" onClick={alCerrar}>
          Listo
        </Boton>
      </div>
    </Modal>
  );
}
