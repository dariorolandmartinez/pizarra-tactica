"use client";

import { useState, type ReactNode } from "react";
import { ELEMENTOS, PALETA, tonoVisible } from "@/core/model/elementos";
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
  actualizarZona,
  actualizarDibujo,
  cambiarCarrera,
} from "@/core/model/operaciones";
import { curvaPorDefecto } from "@/core/geometry/carrera";
import { factorTamano, puntasPorDefecto, type Puntas, type TipoFlecha } from "@/core/model/pizarra";
import { controlCurvaPorDefecto } from "@/core/geometry/flechas";
import { soltarFlecha } from "@/core/geometry/anclaje";
import { estadoDePaso } from "@/core/engine/animacion";
import { usePizarra } from "@/store/pizarra";
import {
  IconoAgrandar,
  IconoBorrar,
  IconoDuplicar,
  IconoGirarDer,
  IconoGirarIzq,
  IconoRecta,
  IconoReducir,
  IconoSoltar,
  IconoTexto,
  IconoCapas,
  IconoCurvar,
  IconoPerfil,
  IconoPuntaAmbas,
  IconoPuntaFinal,
  IconoSinPunta,
  IconoFormaRect,
  IconoFormaCirculo,
  IconoBordeDiscontinuo,
  IconoBordeContinuo,
  IconoRelleno,
  IconoGrosor,
} from "../iconos";
import { IconoFlecha } from "./IconoElemento";

const NOMBRE_FLECHA: Record<TipoFlecha, string> = {
  pase: "Pase",
  desmarque: "Desmarque",
  conduccion: "Conducción",
  linea: "Línea",
  lineaDiscontinua: "Línea discontinua",
};

const SIGUIENTES_PUNTAS: Record<Puntas, Puntas> = {
  final: "ambas",
  ambas: "ninguna",
  ninguna: "final",
};
const NOMBRE_PUNTAS: Record<Puntas, string> = {
  final: "Punta al final",
  ambas: "Doble flecha",
  ninguna: "Sin punta",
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

const segundos = (s: number) => s.toLocaleString("es", { maximumFractionDigits: 2 });
/** Saltos de 0,25 s para «Sale» y «Tarda». */
const SALTO_S = 0.25;
const redondear = (s: number) => Math.round(s / SALTO_S) * SALTO_S;

/** − valor + compacto (Sale / Tarda). */
function Ajuste({
  titulo,
  valor,
  etiquetaMenos,
  etiquetaMas,
  puedeMenos,
  puedeMas,
  alMenos,
  alMas,
}: {
  titulo: string;
  valor: string;
  etiquetaMenos: string;
  etiquetaMas: string;
  puedeMenos: boolean;
  puedeMas: boolean;
  alMenos: () => void;
  alMas: () => void;
}) {
  const boton =
    "grid h-11 w-8 place-items-center sm:w-9 rounded-xl text-[20px] leading-none text-white/90 hover:bg-white/10 active:bg-white/20 disabled:opacity-30";
  return (
    <div className="flex shrink-0 items-center rounded-xl bg-white/6">
      <button
        type="button"
        aria-label={etiquetaMenos}
        title={etiquetaMenos}
        disabled={!puedeMenos}
        onClick={alMenos}
        className={boton}
      >
        −
      </button>
      <div className="flex min-w-[60px] flex-col items-center leading-tight sm:min-w-[68px]">
        <span className="text-[10px] text-white/55">{titulo}</span>
        <span
          className="text-[13px] font-semibold whitespace-nowrap"
          aria-label={`${titulo}: ${valor}`}
        >
          {valor}
        </span>
      </div>
      <button
        type="button"
        aria-label={etiquetaMas}
        title={etiquetaMas}
        disabled={!puedeMas}
        onClick={alMas}
        className={boton}
      >
        +
      </button>
    </div>
  );
}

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
  const [tiposAbiertos, setTiposAbiertos] = useState(false);

  const o = seleccion ? buscarObjeto(doc, seleccion) : null;
  if (!o || !seleccion) return null;

  const factor = factorTamano(doc.campo);
  const desplazamiento = { x: 2.5 * factor, y: 2.5 * factor };
  const nombre =
    o.clase === "elemento"
      ? ELEMENTOS[o.obj.tipo].nombre
      : o.clase === "flecha"
        ? NOMBRE_FLECHA[o.obj.tipo]
        : o.clase === "zona"
          ? o.obj.forma === "rect"
            ? "Rectángulo"
            : "Círculo"
          : o.clase === "dibujo"
            ? "Dibujo"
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
  const puntas: Puntas =
    o.clase === "flecha" ? (o.obj.puntas ?? puntasPorDefecto(o.obj.tipo)) : "final";

  // Carrera hasta este paso (Fase E): solo si el elemento se mueve o gira en él.
  const carrera = (() => {
    if (o.clase !== "elemento" || pasoActual <= 0) return null;
    const a = posicionEnPaso(doc, o.obj, pasoActual - 1);
    const b = posicionEnPaso(doc, o.obj, pasoActual);
    const distancia = Math.hypot(b.x - a.x, b.y - a.y);
    if (distancia < 0.05 && Math.abs(b.rotacion - a.rotacion) < 0.5) return null;
    const paso = doc.pasos[pasoActual]!;
    const datos = paso.posiciones[seleccion];
    return {
      a,
      b,
      corre: distancia >= 0.3,
      curva: datos?.curva,
      retardo: datos?.retardo ?? 0,
      duracion: datos?.duracion ?? paso.duracion,
      duracionPaso: paso.duracion,
    };
  })();
  const fijarTarda = (d: number, dPaso: number) =>
    aplicar(
      cambiarCarrera(seleccion, pasoActual, {
        duracion: Math.abs(d - dPaso) < 1e-6 ? null : d,
      }),
    );

  return (
    <div
      data-testid="panel-seleccion"
      className="pointer-events-auto flex max-w-full flex-col gap-1.5 rounded-2xl bg-slate-950/92 p-1.5 shadow-2xl ring-1 ring-white/10 backdrop-blur"
    >
      {tiposAbiertos && o.clase === "flecha" && (
        <div className="flex touch-pan-x gap-1 overflow-x-auto px-1 py-0.5 [scrollbar-width:none]">
          {(Object.keys(NOMBRE_FLECHA) as TipoFlecha[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-label={NOMBRE_FLECHA[t]}
              aria-pressed={o.obj.tipo === t}
              onClick={() => {
                aplicar(actualizarFlecha(seleccion, { tipo: t }));
                setTiposAbiertos(false);
              }}
              className={`flex shrink-0 flex-col items-center gap-0.5 rounded-xl px-1.5 py-1 text-[11px] text-white/85 ${
                o.obj.tipo === t ? "bg-white/20 ring-2 ring-amber-400" : "hover:bg-white/10"
              }`}
            >
              <IconoFlecha tipo={t} color={o.obj.color} tam={30} />
              <span className="max-w-[64px] truncate">{NOMBRE_FLECHA[t]}</span>
            </button>
          ))}
        </div>
      )}
      {carrera && (
        <div
          data-testid="panel-carrera"
          className="flex flex-wrap items-center justify-center gap-1 border-b border-white/10 pb-1.5"
        >
          <span className="px-1 text-[12px] text-white/60">
            Carrera<span className="hidden sm:inline"> hasta el paso {pasoActual + 1}</span>
          </span>
          {carrera.corre && (
            <BotonPanel
              etiqueta={carrera.curva ? "Enderezar la carrera" : "Curvar la carrera"}
              activo={!!carrera.curva}
              onClick={() =>
                aplicar(
                  cambiarCarrera(seleccion, pasoActual, {
                    curva: carrera.curva ? null : curvaPorDefecto(carrera.a, carrera.b),
                  }),
                )
              }
            >
              {carrera.curva ? <IconoRecta /> : <IconoCurvar />}
            </BotonPanel>
          )}
          <Ajuste
            titulo="Sale"
            valor={carrera.retardo <= 0 ? "al empezar" : `+${segundos(carrera.retardo)} s`}
            etiquetaMenos="Sale antes"
            etiquetaMas="Sale más tarde"
            puedeMenos={carrera.retardo > 0}
            puedeMas={carrera.retardo < 5}
            alMenos={() =>
              aplicar(
                cambiarCarrera(seleccion, pasoActual, {
                  retardo: redondear(Math.max(0, carrera.retardo - SALTO_S)) || null,
                }),
              )
            }
            alMas={() =>
              aplicar(
                cambiarCarrera(seleccion, pasoActual, {
                  retardo: redondear(Math.min(5, carrera.retardo + SALTO_S)),
                }),
              )
            }
          />
          <Ajuste
            titulo="Tarda"
            valor={`${segundos(carrera.duracion)} s`}
            etiquetaMenos="Más rápido"
            etiquetaMas="Más lento"
            puedeMenos={carrera.duracion > SALTO_S + 1e-6}
            puedeMas={carrera.duracion < 6}
            alMenos={() =>
              fijarTarda(
                Math.max(SALTO_S, redondear(carrera.duracion - SALTO_S)),
                carrera.duracionPaso,
              )
            }
            alMas={() =>
              fijarTarda(Math.min(6, redondear(carrera.duracion + SALTO_S)), carrera.duracionPaso)
            }
          />
        </div>
      )}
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
              style={{ background: tonoVisible(c) }}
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
          onClick={() => {
            setColoresAbiertos((v) => !v);
            setTiposAbiertos(false);
          }}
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
            <BotonPanel
              etiqueta={`Tipo: ${NOMBRE_FLECHA[o.obj.tipo]} (tocar para cambiar)`}
              activo={tiposAbiertos}
              onClick={() => {
                setTiposAbiertos((v) => !v);
                setColoresAbiertos(false);
              }}
            >
              <IconoFlecha tipo={o.obj.tipo} color={o.obj.color} tam={28} />
            </BotonPanel>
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
            <BotonPanel
              etiqueta={`Puntas: ${NOMBRE_PUNTAS[puntas]} (tocar para cambiar)`}
              onClick={() =>
                aplicar(actualizarFlecha(seleccion, { puntas: SIGUIENTES_PUNTAS[puntas] }))
              }
            >
              {puntas === "final" ? (
                <IconoPuntaFinal />
              ) : puntas === "ambas" ? (
                <IconoPuntaAmbas />
              ) : (
                <IconoSinPunta />
              )}
            </BotonPanel>
            {(o.obj.desdeId || o.obj.hastaId) && (
              <BotonPanel
                etiqueta="Pegada a jugadores: soltar"
                onClick={() => {
                  const vista =
                    estadoDePaso(doc, pasoActual).flechas.find((x) => x.f.id === o.obj.id)?.f ??
                    o.obj;
                  aplicar(actualizarFlecha(seleccion, soltarFlecha(vista)));
                }}
              >
                <IconoSoltar />
              </BotonPanel>
            )}
            {o.obj.control ? (
              <BotonPanel
                etiqueta="Enderezar"
                onClick={() => aplicar(actualizarFlecha(seleccion, { control: undefined }))}
              >
                <IconoRecta />
              </BotonPanel>
            ) : (
              <BotonPanel
                etiqueta="Curvar (luego ajusta con el punto naranja)"
                onClick={() =>
                  aplicar(
                    actualizarFlecha(seleccion, {
                      control: controlCurvaPorDefecto(o.obj.desde, o.obj.hasta),
                    }),
                  )
                }
              >
                <IconoCurvar />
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

        {o.clase === "zona" && (
          <>
            <Separador />
            <BotonPanel
              etiqueta={o.obj.forma === "rect" ? "Cambiar a círculo" : "Cambiar a rectángulo"}
              onClick={() =>
                aplicar(
                  actualizarZona(seleccion, { forma: o.obj.forma === "rect" ? "elipse" : "rect" }),
                )
              }
            >
              {o.obj.forma === "rect" ? <IconoFormaRect /> : <IconoFormaCirculo />}
            </BotonPanel>
            <BotonPanel
              etiqueta={
                o.obj.discontinua
                  ? "Borde discontinuo (tocar para continuo)"
                  : "Borde continuo (tocar para discontinuo)"
              }
              onClick={() =>
                aplicar(actualizarZona(seleccion, { discontinua: !o.obj.discontinua }))
              }
            >
              {o.obj.discontinua ? <IconoBordeDiscontinuo /> : <IconoBordeContinuo />}
            </BotonPanel>
            <BotonPanel
              etiqueta={o.obj.relleno ? "Quitar relleno" : "Poner relleno"}
              activo={o.obj.relleno}
              onClick={() => aplicar(actualizarZona(seleccion, { relleno: !o.obj.relleno }))}
            >
              <IconoRelleno />
            </BotonPanel>
          </>
        )}

        {o.clase === "dibujo" && (
          <BotonPanel
            etiqueta="Grosor (tocar para cambiar)"
            onClick={() =>
              aplicar(
                actualizarDibujo(seleccion, {
                  grosor: o.obj.grosor < 0.9 ? 1 : o.obj.grosor < 1.5 ? 1.8 : 0.6,
                }),
              )
            }
          >
            <IconoGrosor />
          </BotonPanel>
        )}

        {(o.clase === "zona" || o.clase === "dibujo") && hayPasos && (
          <BotonPanel
            etiqueta={o.obj.paso ? "Ver en todos los pasos" : "Ver solo en este paso"}
            activo={o.obj.paso === undefined}
            onClick={() => {
              const paso = o.obj.paso ? undefined : idPaso;
              aplicar(
                o.clase === "zona"
                  ? actualizarZona(seleccion, { paso })
                  : actualizarDibujo(seleccion, { paso }),
              );
            }}
          >
            <IconoCapas />
          </BotonPanel>
        )}

        {(o.clase === "elemento" || o.clase === "texto") && (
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
