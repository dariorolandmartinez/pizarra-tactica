"use client";

import type { ReactNode } from "react";
import {
  COLOR_FLECHA,
  PRESETS_JUGADORES,
  PRESETS_MATERIAL,
  type Preset,
} from "@/core/model/elementos";
import type { TipoFlecha } from "@/core/model/pizarra";
import { alternarCapa } from "@/core/model/operaciones";
import { CAPAS, type NombreCapa } from "@/core/tacticas/capas";
import { usePizarra, type Herramienta } from "@/store/pizarra";
import {
  IconoAsistente,
  IconoCapaBloque,
  IconoCapaCarriles,
  IconoCapaDefensor,
  IconoCapaEspacios,
  IconoCapasTacticas,
  IconoFlechas,
  IconoJugadores,
  IconoLapiz,
  IconoMaterial,
  IconoMover,
  IconoTexto,
} from "../iconos";
import { IconoElemento, IconoFlecha, IconoTrazoLibre, IconoZona } from "./IconoElemento";

export type Categoria = "jugadores" | "material" | "flechas" | "dibujo" | "capas";

const ICONO_CAPA: Record<NombreCapa, () => ReactNode> = {
  bloque: IconoCapaBloque,
  ultimoDefensor: IconoCapaDefensor,
  carriles: IconoCapaCarriles,
  espacios: IconoCapaEspacios,
};

const FLECHAS: ReadonlyArray<{ tipo: TipoFlecha; etiqueta: string }> = [
  { tipo: "pase", etiqueta: "Pase" },
  { tipo: "desmarque", etiqueta: "Desmarque" },
  { tipo: "conduccion", etiqueta: "Conducción" },
  { tipo: "linea", etiqueta: "Línea" },
  { tipo: "lineaDiscontinua", etiqueta: "Discontinua" },
];

function iguales(a: Herramienta, b: Herramienta): boolean {
  if (a.tipo !== b.tipo) return false;
  if (a.tipo === "colocar" && b.tipo === "colocar") return a.presetId === b.presetId;
  if (a.tipo === "flecha" && b.tipo === "flecha") return a.flecha === b.flecha;
  if (a.tipo === "zona" && b.tipo === "zona") return a.forma === b.forma;
  return true;
}

function BotonCategoria({
  activo,
  etiqueta,
  icono,
  onClick,
  herramienta = false,
}: {
  activo: boolean;
  etiqueta: string;
  icono: ReactNode;
  onClick: () => void;
  /** true = es una herramienta (se resalta en ámbar); false = abre una categoría. */
  herramienta?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`flex min-h-12 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors sm:min-w-12 sm:flex-none sm:px-3 ${
        activo
          ? herramienta
            ? "bg-amber-400 text-white"
            : "bg-white/15 text-white"
          : "text-white/85 hover:bg-white/10 active:bg-white/20"
      }`}
    >
      {icono}
      <span>{etiqueta}</span>
    </button>
  );
}

function BotonHerramienta({
  activo,
  etiqueta,
  icono,
  onClick,
  ancho = false,
}: {
  activo: boolean;
  etiqueta: string;
  icono: ReactNode;
  onClick: () => void;
  ancho?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      aria-label={etiqueta}
      title={etiqueta}
      className={`flex min-h-14 ${ancho ? "w-[88px]" : "w-[62px]"} shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] leading-tight font-medium transition-colors ${
        activo
          ? "bg-white/20 text-white ring-2 ring-amber-400"
          : "text-white/80 hover:bg-white/10 active:bg-white/20"
      }`}
    >
      {icono}
      <span className="w-full truncate px-0.5 text-center">{etiqueta}</span>
    </button>
  );
}

export function Paleta({
  categoria,
  alCambiarCategoria,
  alAbrirAsistente,
}: {
  categoria: Categoria;
  alCambiarCategoria: (c: Categoria) => void;
  alAbrirAsistente: () => void;
}) {
  const herramienta = usePizarra((s) => s.herramienta);
  const fijar = usePizarra((s) => s.fijarHerramienta);
  const capasActivas = usePizarra((s) => s.doc.capas);
  const aplicar = usePizarra((s) => s.aplicar);

  /** Pulsar la herramienta activa otra vez vuelve a «Mover». */
  const elegir = (h: Herramienta) => fijar(iguales(h, herramienta) ? { tipo: "mover" } : h);

  const preset = (p: Preset) => {
    const h: Herramienta = { tipo: "colocar", presetId: p.id };
    return (
      <BotonHerramienta
        key={p.id}
        activo={iguales(h, herramienta)}
        etiqueta={p.etiqueta}
        icono={
          <IconoElemento
            tipo={p.tipo}
            color={p.color}
            dorsal={p.tipo === "jugador" ? (p.id === "portero" ? "1" : "") : undefined}
          />
        }
        onClick={() => elegir(h)}
      />
    );
  };

  const items =
    categoria === "capas"
      ? CAPAS.map(({ id, nombre }) => {
          const Icono = ICONO_CAPA[id];
          return (
            <BotonHerramienta
              key={id}
              activo={!!capasActivas?.[id]}
              etiqueta={nombre}
              icono={
                <span className="grid h-[34px] w-[34px] place-items-center">
                  <Icono />
                </span>
              }
              onClick={() => aplicar(alternarCapa(id))}
              ancho
            />
          );
        })
      : categoria === "jugadores"
        ? PRESETS_JUGADORES.map(preset)
        : categoria === "material"
          ? PRESETS_MATERIAL.map(preset)
          : categoria === "flechas"
            ? FLECHAS.map(({ tipo, etiqueta }) => {
                const h: Herramienta = { tipo: "flecha", flecha: tipo };
                return (
                  <BotonHerramienta
                    key={tipo}
                    activo={iguales(h, herramienta)}
                    etiqueta={etiqueta}
                    icono={<IconoFlecha tipo={tipo} color={COLOR_FLECHA[tipo]} />}
                    onClick={() => elegir(h)}
                  />
                );
              })
            : [
                <BotonHerramienta
                  key="lapiz"
                  activo={herramienta.tipo === "lapiz"}
                  etiqueta="Lápiz"
                  icono={<IconoTrazoLibre />}
                  onClick={() => elegir({ tipo: "lapiz" })}
                />,
                ...(["rect", "elipse"] as const).map((forma) => {
                  const h: Herramienta = { tipo: "zona", forma };
                  return (
                    <BotonHerramienta
                      key={forma}
                      activo={iguales(h, herramienta)}
                      etiqueta={forma === "rect" ? "Rectángulo" : "Círculo"}
                      icono={<IconoZona forma={forma} />}
                      onClick={() => elegir(h)}
                    />
                  );
                }),
                <BotonHerramienta
                  key="texto"
                  activo={herramienta.tipo === "texto"}
                  etiqueta="Texto"
                  icono={
                    <span className="grid h-[34px] w-[34px] place-items-center">
                      <IconoTexto />
                    </span>
                  }
                  onClick={() => elegir({ tipo: "texto" })}
                />,
              ];

  return (
    <nav
      aria-label="Herramientas"
      data-testid="paleta"
      className="pointer-events-auto flex w-full max-w-[min(100%,1100px)] flex-col gap-1 rounded-2xl bg-slate-950/90 p-1.5 shadow-2xl ring-1 ring-white/10 backdrop-blur sm:w-auto sm:flex-row sm:items-center"
    >
      <div className="flex gap-1 sm:shrink-0">
        <BotonCategoria
          activo={herramienta.tipo === "mover"}
          etiqueta="Mover"
          herramienta
          icono={<IconoMover />}
          onClick={() => fijar({ tipo: "mover" })}
        />
        <BotonCategoria
          activo={categoria === "jugadores"}
          etiqueta="Jugadores"
          icono={<IconoJugadores />}
          onClick={() => alCambiarCategoria("jugadores")}
        />
        <BotonCategoria
          activo={categoria === "material"}
          etiqueta="Material"
          icono={<IconoMaterial />}
          onClick={() => alCambiarCategoria("material")}
        />
        <BotonCategoria
          activo={categoria === "flechas"}
          etiqueta="Flechas"
          icono={<IconoFlechas />}
          onClick={() => alCambiarCategoria("flechas")}
        />
        <BotonCategoria
          activo={categoria === "dibujo"}
          etiqueta="Dibujo"
          icono={<IconoLapiz />}
          onClick={() => alCambiarCategoria("dibujo")}
        />
        <BotonCategoria
          activo={categoria === "capas"}
          etiqueta="Capas"
          icono={<IconoCapasTacticas />}
          onClick={() => alCambiarCategoria("capas")}
        />
        <BotonCategoria
          activo={false}
          etiqueta="Asistente"
          icono={<IconoAsistente />}
          onClick={alAbrirAsistente}
        />
      </div>
      <div className="mx-1 hidden h-10 w-px bg-white/15 sm:block" />
      <div
        className="flex touch-pan-x gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
        role="toolbar"
        aria-label={`Añadir: ${categoria}`}
      >
        {items}
      </div>
    </nav>
  );
}
