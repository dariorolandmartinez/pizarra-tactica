"use client";

import { useState, type ReactNode } from "react";
import { ELEMENTOS, PALETA } from "@/core/model/elementos";
import {
  actualizarElemento,
  actualizarFlecha,
  actualizarTexto,
  borrar,
  buscarObjeto,
  cambiarColor,
  duplicar,
  moverEnPaso,
  posicionEnPaso,
} from "@/core/model/operaciones";
import { factorTamano, type TipoFlecha } from "@/core/model/pizarra";
import { usePizarra } from "@/store/pizarra";
import {
  IconoAgrandar,
  IconoBorrar,
  IconoDuplicar,
  IconoGirarDer,
  IconoGirarIzq,
  IconoRecta,
  IconoReducir,
  IconoTexto,
  IconoCapas,
  IconoPerfil,
} from "../iconos";
import { IconoFlecha } from "./IconoElemento";

const NOMBRE_FLECHA: Record<TipoFlecha, string> = {
  pase: "Pase",
  desmarque: "Desmarque",
  conduccion: "Conducción",
  linea: "Línea",
};

function BotonPanel({
  etiqueta,
  children,
  onClick,
  peligro = false,
  activo = false,
}: {
  etiqueta: string;
  children: ReactNode;
  onClick: () => void;
  peligro?: boolean;
  activo?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      title={etiqueta}
      aria-pressed={activo || undefined}
      className={`grid h-11 min-w-10 shrink-0 place-items-center rounded-xl px-1.5 transition-colors sm:min-w-11 sm:px-2 ${
        peligro
          ? "text-red-300 hover:bg-red-500/20 active:bg-red-500/30"
          : activo
            ? "bg-white/20 text-white ring-2 ring-amber-400"
            : "text-white/90 hover:bg-white/10 active:bg-white/20"
      }`}
    >
      {children}
    </button>
  );
}

const Separador = () => <div className="mx-0.5 hidden h-8 w-px shrink-0 bg-white/15 sm:block" />;

/** Campo de texto que confirma al salir o con Intro (un solo paso de deshacer por edición). */
function CampoTexto({
  valor,
  etiqueta,
  ancho,
  max,
  alConfirmar,
}: {
  valor: string;
  etiqueta: string;
  ancho: string;
  max: number;
  alConfirmar: (v: string) => void;
}) {
  const [texto, setTexto] = useState(valor);
  const [previo, setPrevio] = useState(valor);
  if (valor !== previo) {
    setPrevio(valor);
    setTexto(valor);
  }
  return (
    <label className="flex shrink-0 items-center gap-1.5 text-[12px] text-white/60">
      <span className="hidden sm:inline">{etiqueta}</span>
      <input
        aria-label={etiqueta}
        placeholder={etiqueta}
        value={texto}
        maxLength={max}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => texto !== valor && alConfirmar(texto.trim())}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          e.stopPropagation();
        }}
        className={`${ancho} h-10 rounded-lg bg-white/10 px-2 text-center text-[16px] font-semibold text-white outline-none select-text placeholder:text-[13px] placeholder:font-normal placeholder:text-white/40 focus:ring-2 focus:ring-amber-400`}
      />
    </label>
  );
}

export function PanelSeleccion({ alEditarTexto }: { alEditarTexto: (id: string) => void }) {
  const doc = usePizarra((s) => s.doc);
  const seleccion = usePizarra((s) => s.seleccion);
  const aplicar = usePizarra((s) => s.aplicar);
  const pasoActual = usePizarra((s) => s.pasoActual);
  const [coloresAbiertos, setColoresAbiertos] = useState(false);

  const o = seleccion ? buscarObjeto(doc, seleccion) : null;
  if (!o || !seleccion) return null;

  const factor = factorTamano(doc.campo);
  const desplazamiento = { x: 2.5 * factor, y: 2.5 * factor };
  const nombre =
    o.clase === "elemento"
      ? ELEMENTOS[o.obj.tipo].nombre
      : o.clase === "flecha"
        ? NOMBRE_FLECHA[o.obj.tipo]
        : "Texto";

  const escalar = (k: number) => {
    if (o.clase === "elemento") {
      aplicar(
        actualizarElemento(seleccion, { escala: Math.min(5, Math.max(0.3, o.obj.escala * k)) }),
      );
    } else if (o.clase === "texto") {
      aplicar(actualizarTexto(seleccion, { escala: Math.min(5, Math.max(0.3, o.obj.escala * k)) }));
    }
  };
  const girar = (g: number) => {
    if (o.clase === "elemento") {
      // El giro (y el perfil del jugador) se guarda en el paso actual, así se puede animar.
      const pos = posicionEnPaso(doc, o.obj, pasoActual);
      aplicar(
        moverEnPaso(
          seleccion,
          { x: pos.x, y: pos.y, rotacion: (pos.rotacion + g + 360) % 360 },
          pasoActual,
        ),
      );
    } else if (o.clase === "texto") {
      aplicar(actualizarTexto(seleccion, { rotacion: (o.obj.rotacion + g + 360) % 360 }));
    }
  };
  const esJugador = o.clase === "elemento" && o.obj.tipo === "jugador";
  const conPerfil = o.clase === "elemento" && o.obj.perfil === true;
  const girable =
    o.clase === "texto" || (o.clase === "elemento" && (ELEMENTOS[o.obj.tipo].girable || conPerfil));
  const pasoGiro = esJugador ? 45 : 15;
  const hayPasos = doc.pasos.length > 1;
  const idPaso = doc.pasos[pasoActual]?.id;

  return (
    <div
      data-testid="panel-seleccion"
      className="pointer-events-auto flex max-w-full flex-col gap-1.5 rounded-2xl bg-slate-950/92 p-1.5 shadow-2xl ring-1 ring-white/10 backdrop-blur"
    >
      {coloresAbiertos && (
        <div className="flex touch-pan-x gap-1.5 overflow-x-auto px-1 py-1 [scrollbar-width:none]">
          {PALETA.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              onClick={() => {
                aplicar(cambiarColor(seleccion, c));
                setColoresAbiertos(false);
              }}
              className={`h-9 w-9 shrink-0 rounded-full ring-2 ring-offset-2 ring-offset-slate-950 ${
                o.obj.color.toLowerCase() === c ? "ring-amber-400" : "ring-white/20"
              }`}
              style={{ background: c }}
            />
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-center gap-0.5">
        <span className="hidden shrink-0 px-2 text-[13px] font-semibold text-white/70 sm:inline">
          {nombre}
        </span>
        <BotonPanel
          etiqueta="Color"
          activo={coloresAbiertos}
          onClick={() => setColoresAbiertos((v) => !v)}
        >
          <span
            className="block h-6 w-6 rounded-full ring-2 ring-white/70"
            style={{ background: o.obj.color }}
          />
        </BotonPanel>

        {o.clase === "elemento" && o.obj.tipo === "jugador" && (
          <>
            <CampoTexto
              etiqueta="Dorsal"
              valor={o.obj.dorsal ?? ""}
              ancho="w-12 sm:w-14"
              max={3}
              alConfirmar={(v) => aplicar(actualizarElemento(seleccion, { dorsal: v }))}
            />
            <CampoTexto
              etiqueta="Nombre"
              valor={o.obj.nombre ?? ""}
              ancho="w-[4.5rem] sm:w-24"
              max={16}
              alConfirmar={(v) =>
                aplicar(actualizarElemento(seleccion, { nombre: v || undefined }))
              }
            />
            <BotonPanel
              etiqueta={conPerfil ? "Quitar perfil" : "Mostrar perfil (hacia dónde mira)"}
              activo={conPerfil}
              onClick={() =>
                aplicar(actualizarElemento(seleccion, { perfil: !conPerfil || undefined }))
              }
            >
              <IconoPerfil />
            </BotonPanel>
          </>
        )}

        {o.clase === "flecha" && (
          <>
            <Separador />
            {(Object.keys(NOMBRE_FLECHA) as TipoFlecha[]).map((t) => (
              <BotonPanel
                key={t}
                etiqueta={NOMBRE_FLECHA[t]}
                activo={o.obj.tipo === t}
                onClick={() => aplicar(actualizarFlecha(seleccion, { tipo: t }))}
              >
                <IconoFlecha tipo={t} color={o.obj.color} tam={28} />
              </BotonPanel>
            ))}
            {hayPasos && (
              <BotonPanel
                etiqueta={o.obj.paso ? "Ver en todos los pasos" : "Ver solo en este paso"}
                activo={o.obj.paso === undefined}
                onClick={() =>
                  aplicar(actualizarFlecha(seleccion, { paso: o.obj.paso ? undefined : idPaso }))
                }
              >
                <IconoCapas />
              </BotonPanel>
            )}
            {o.obj.control && (
              <BotonPanel
                etiqueta="Enderezar"
                onClick={() => aplicar(actualizarFlecha(seleccion, { control: undefined }))}
              >
                <IconoRecta />
              </BotonPanel>
            )}
          </>
        )}

        {o.clase === "texto" && (
          <>
            <BotonPanel etiqueta="Editar texto" onClick={() => alEditarTexto(seleccion)}>
              <IconoTexto />
            </BotonPanel>
            {hayPasos && (
              <BotonPanel
                etiqueta={o.obj.paso ? "Ver en todos los pasos" : "Ver solo en este paso"}
                activo={o.obj.paso === undefined}
                onClick={() =>
                  aplicar(actualizarTexto(seleccion, { paso: o.obj.paso ? undefined : idPaso }))
                }
              >
                <IconoCapas />
              </BotonPanel>
            )}
          </>
        )}

        {o.clase !== "flecha" && (
          <>
            <Separador />
            <BotonPanel etiqueta="Más pequeño" onClick={() => escalar(1 / 1.2)}>
              <IconoReducir />
            </BotonPanel>
            <BotonPanel etiqueta="Más grande" onClick={() => escalar(1.2)}>
              <IconoAgrandar />
            </BotonPanel>
          </>
        )}
        {girable && (
          <>
            <BotonPanel etiqueta="Girar a la izquierda" onClick={() => girar(-pasoGiro)}>
              <IconoGirarIzq />
            </BotonPanel>
            <BotonPanel etiqueta="Girar a la derecha" onClick={() => girar(pasoGiro)}>
              <IconoGirarDer />
            </BotonPanel>
          </>
        )}

        <Separador />
        <BotonPanel
          etiqueta="Duplicar"
          onClick={() => {
            const { receta, nuevos } = duplicar(doc, [seleccion], desplazamiento, pasoActual);
            aplicar(receta, nuevos[0] ?? null);
          }}
        >
          <IconoDuplicar />
        </BotonPanel>
        <BotonPanel etiqueta="Borrar" peligro onClick={() => aplicar(borrar([seleccion]), null)}>
          <IconoBorrar />
        </BotonPanel>
      </div>
    </div>
  );
}
