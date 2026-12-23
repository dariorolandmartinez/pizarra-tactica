"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { estadoAnimado, posicionesPorPaso, TIEMPOS } from "@/core/engine/animacion";
import {
  actualizarPantalla,
  avanzar as avanzarPantalla,
  irA,
  PRIMERA,
  repetirEnPantalla,
  retroceder,
  todoSeguidoEnPantalla,
  velocidadEnPantalla,
  type EstadoDiapositivas,
} from "@/core/engine/diapositivas";
import {
  instante,
  NOMBRE_VELOCIDAD,
  pasoVisible,
  siguienteVelocidad,
  VELOCIDADES,
  type Velocidad,
} from "@/core/engine/presentacion";
import { camaraEditor, orientacionEfectiva, rectVisible } from "@/core/geometry/camaraEditor";
import type { Pizarra } from "@/core/model/pizarra";
import { mantenerPantallaEncendida } from "@/export/guardar";
import { pintarPizarra } from "@/render/pintarPizarra";
import { IconoAnterior, IconoCerrar, IconoRepetir, IconoSeguido, IconoSiguiente } from "../iconos";

const CLAVE_VELOCIDAD = "presentacion-velocidad";
const OCULTAR_MS = 3000;
const FONDO = "#0e1116";

/** Una pantalla de la presentación: un campo animado o una de texto (portada, ficha). */
export type Pantalla =
  | {
      readonly tipo: "campo";
      readonly doc: Pizarra;
      readonly titulo: string;
      readonly etiqueta?: string;
    }
  | {
      readonly tipo: "texto";
      readonly titulo: string;
      readonly etiqueta?: string;
      readonly contenido: ReactNode;
    };

function velocidadGuardada(): Velocidad {
  try {
    const v = Number(localStorage.getItem(CLAVE_VELOCIDAD));
    return (VELOCIDADES as readonly number[]).includes(v) ? (v as Velocidad) : 1;
  } catch {
    return 1;
  }
}

function BotonControl({
  etiqueta,
  children,
  onClick,
  desactivado = false,
  ancho = false,
}: {
  etiqueta: string;
  children: ReactNode;
  onClick: () => void;
  desactivado?: boolean;
  ancho?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      disabled={desactivado}
      onClick={onClick}
      className={`grid h-12 shrink-0 place-items-center rounded-xl text-white transition-colors hover:bg-white/12 active:bg-white/20 disabled:opacity-30 ${
        ancho ? "px-3 text-[14px] font-semibold" : "w-12"
      }`}
    >
      {children}
    </button>
  );
}

/** Presentar un ejercicio suelto: una sola pantalla de campo. */
export function Presentacion({ doc, alSalir }: { doc: Pizarra; alSalir: () => void }) {
  const pantallas = useMemo<Pantalla[]>(() => [{ tipo: "campo", doc, titulo: doc.nombre }], [doc]);
  return <Presentador titulo={doc.nombre} pantallas={pantallas} alSalir={alSalir} />;
}

/**
 * Modo presentación: a pantalla completa, sin botones (aparecen al tocar o mover el ratón y se
 * esconden solos). Tocar a la derecha avanza (un paso del campo, o la pantalla siguiente), a la
 * izquierda vuelve. Teclado: → Espacio AvPág (mandos de diapositivas) / ← RePág, R repite,
 * P todo seguido, V velocidad, Inicio, Esc sale. Los campos usan el mismo motor que el vídeo.
 */
export function Presentador({
  titulo,
  pantallas,
  alSalir,
}: {
  titulo: string;
  pantallas: readonly Pantalla[];
  alSalir: () => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const estado = useRef<EstadoDiapositivas>(PRIMERA);
  const [velocidad, setVelocidad] = useState<Velocidad>(velocidadGuardada);
  const velocidadRef = useRef(velocidad);
  const [indice, setIndice] = useState(0);
  const [paso, setPaso] = useState(0);
  const [moviendo, setMoviendo] = useState(false);
  const [controles, setControles] = useState(true);
  const [ayuda, setAyuda] = useState(true);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const salir = useRef(alSalir);
  useEffect(() => {
    salir.current = alSalir;
  });
  // El ejercicio de cada pantalla (null en las de texto).
  const docs: (Pizarra | null)[] = useMemo(
    () => pantallas.map((p) => (p.tipo === "campo" ? p.doc : null)),
    [pantallas],
  );
  const actual = pantallas[indice];
  const docActual = actual?.tipo === "campo" ? actual.doc : null;
  const totalPasos = docActual?.pasos.length ?? 0;
  const ultima = indice >= pantallas.length - 1;

  const mostrarControles = useCallback(() => {
    setControles(true);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setControles(false), OCULTAR_MS);
  }, []);

  const cambiar = useCallback(
    (f: (e: EstadoDiapositivas, ahora: number, v: number) => EstadoDiapositivas) => {
      estado.current = f(estado.current, performance.now(), velocidadRef.current);
      setAyuda(false);
    },
    [],
  );
  const avanzar = useCallback(
    () => cambiar((e, a, v) => avanzarPantalla(docs, e, a, v)),
    [cambiar, docs],
  );
  const volver = useCallback(() => cambiar((e, a) => retroceder(docs, e, a)), [cambiar, docs]);
  const otraVez = useCallback(
    () => cambiar((e, a, v) => repetirEnPantalla(docs, e, a, v)),
    [cambiar, docs],
  );
  const seguido = useCallback(
    () => cambiar((e, a, v) => todoSeguidoEnPantalla(docs, e, a, v)),
    [cambiar, docs],
  );
  const alPrincipio = useCallback(() => cambiar(() => irA(docs, 0)), [cambiar, docs]);
  const cambiarVelocidad = useCallback(() => {
    const v = siguienteVelocidad(velocidadRef.current);
    velocidadRef.current = v;
    setVelocidad(v);
    try {
      localStorage.setItem(CLAVE_VELOCIDAD, String(v));
    } catch {
      // sin almacenamiento: solo para esta vez
    }
    estado.current = velocidadEnPantalla(docs, estado.current, performance.now(), v);
  }, [docs]);

  // Pintar: cada fotograma mientras algo se mueve; si no, solo al cambiar o al girar la pantalla.
  useEffect(() => {
    const c = lienzo.current;
    const r = raiz.current;
    if (!c || !r) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const preparados = new Map<
      number,
      { rect: ReturnType<typeof rectVisible>; porPaso: ReturnType<typeof posicionesPorPaso> }
    >();
    let raf = 0;
    let ultimo = "";
    const pintar = () => {
      const ahora = performance.now();
      estado.current = actualizarPantalla(docs, estado.current, ahora);
      const e = estado.current;
      const doc = docs[e.i];
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const ancho = Math.max(1, Math.round(r.clientWidth * dpr));
      const alto = Math.max(1, Math.round(r.clientHeight * dpr));
      const t = doc ? instante(doc, e.campo, ahora) : 0;
      const clave = `${e.i}|${ancho}x${alto}@${t.toFixed(4)}`;
      if (clave !== ultimo) {
        ultimo = clave;
        if (c.width !== ancho || c.height !== alto) {
          c.width = ancho;
          c.height = alto;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = FONDO;
        ctx.fillRect(0, 0, ancho, alto);
        if (doc) {
          let p = preparados.get(e.i);
          if (!p) {
            p = { rect: rectVisible(doc.campo, doc.vista), porPaso: posicionesPorPaso(doc) };
            preparados.set(e.i, p);
          }
          const o = orientacionEfectiva(doc.orientacion, ancho, alto, p.rect);
          pintarPizarra(
            ctx,
            doc,
            camaraEditor(p.rect, o, ancho, alto),
            estadoAnimado(doc, t, TIEMPOS, p.porPaso),
          );
        }
      }
      const visible = doc ? pasoVisible(doc, e.campo, ahora) : -1;
      r.dataset.pantalla = String(e.i + 1);
      r.dataset.paso = String(visible + 1);
      r.dataset.moviendo = e.campo.movimiento && doc ? "si" : "no";
      setIndice(e.i);
      setPaso(Math.max(0, visible));
      setMoviendo(!!(doc && e.campo.movimiento));
      raf = requestAnimationFrame(pintar);
    };
    raf = requestAnimationFrame(pintar);
    return () => cancelAnimationFrame(raf);
  }, [docs]);

  // Pantalla completa, pantalla siempre encendida y botón «atrás» del móvil.
  useEffect(() => {
    const r = raiz.current;
    let liberar: (() => void) | null = null;
    let activa = true;
    void mantenerPantallaEncendida().then((f) => {
      if (activa) liberar = f;
      else f();
    });
    let enPantallaCompleta = false;
    const alCambiarPantalla = () => {
      if (document.fullscreenElement) enPantallaCompleta = true;
      else if (enPantallaCompleta) salir.current();
    };
    document.addEventListener("fullscreenchange", alCambiarPantalla);
    if (r?.requestFullscreen && !document.fullscreenElement) {
      r.requestFullscreen({ navigationUI: "hide" }).catch(() => {
        // Sin pantalla completa (p. ej. iPhone): se ve igual, ocupando toda la ventana.
      });
    }
    history.pushState({ presentacion: true }, "", location.href);
    // «Atrás» del móvil: sale de la presentación sin salir de donde estaba.
    const alVolverAtras = () => {
      if (!(history.state as { presentacion?: boolean } | null)?.presentacion) salir.current();
    };
    window.addEventListener("popstate", alVolverAtras);
    return () => {
      activa = false;
      liberar?.();
      document.removeEventListener("fullscreenchange", alCambiarPantalla);
      window.removeEventListener("popstate", alVolverAtras);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      if ((history.state as { presentacion?: boolean } | null)?.presentacion) history.back();
    };
  }, []);

  // Teclado (también los mandos de diapositivas, que envían AvPág / RePág).
  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => {
      // Nada llega a la pantalla de debajo (Supr, Ctrl+Z… no deben tocar el ejercicio).
      ev.stopPropagation();
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const k = ev.key;
      if (["ArrowRight", "ArrowDown", " ", "PageDown", "Enter"].includes(k)) avanzar();
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(k)) volver();
      else if (k === "Home") alPrincipio();
      else if (k === "r" || k === "R") otraVez();
      else if (k === "p" || k === "P") seguido();
      else if (k === "v" || k === "V") cambiarVelocidad();
      else if (k === "Escape") salir.current();
      else return;
      ev.preventDefault();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [avanzar, volver, alPrincipio, otraVez, seguido, cambiarVelocidad]);

  // Los controles empiezan visibles y se esconden solos.
  useEffect(() => {
    temporizador.current = setTimeout(() => setControles(false), OCULTAR_MS);
    return () => {
      if (temporizador.current) clearTimeout(temporizador.current);
    };
  }, []);

  const indicador = [
    actual?.etiqueta,
    actual?.tipo === "campo" ? `Paso ${paso + 1} de ${totalPasos}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const hayMasDeUno = pantallas.length > 1 || totalPasos > 1;

  return (
    <div
      ref={raiz}
      role="dialog"
      aria-label={`Presentación: ${titulo}`}
      data-testid="presentacion"
      className={`fixed inset-0 z-[70] touch-none overflow-hidden bg-fondo select-none ${
        controles ? "" : "cursor-none"
      }`}
      onPointerMove={(e) => {
        if (e.pointerType === "mouse") mostrarControles();
      }}
    >
      {/* Zonas para tocar: el tercio izquierdo vuelve, el resto avanza. */}
      <div
        className="absolute inset-0"
        onPointerUp={(e) => {
          if (e.button !== 0) return;
          if (e.clientX < window.innerWidth / 3) volver();
          else avanzar();
          mostrarControles();
        }}
      >
        <canvas ref={lienzo} className="absolute inset-0 h-full w-full" />
        {actual?.tipo === "texto" && (
          <div
            className="absolute inset-0 flex touch-pan-y justify-center overflow-y-auto overscroll-contain bg-fondo text-white"
            data-testid="pantalla-texto"
          >
            <div className="my-auto w-full max-w-3xl px-6 pt-20 pb-28 sm:px-10">
              {actual.contenido}
            </div>
          </div>
        )}
      </div>

      <div
        className={`pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3 transition-opacity duration-300 ${
          controles ? "opacity-100" : "opacity-0"
        }`}
      >
        <span className="max-w-[70%] truncate rounded-xl bg-slate-950/70 px-3 py-2 text-[15px] font-semibold text-white backdrop-blur">
          {actual?.tipo === "campo" ? actual.titulo : titulo}
        </span>
        <span className={controles ? "pointer-events-auto" : ""}>
          <span className="block rounded-xl bg-slate-950/70 backdrop-blur">
            <BotonControl etiqueta="Salir de la presentación" onClick={() => salir.current()}>
              <IconoCerrar />
            </BotonControl>
          </span>
        </span>
      </div>

      {ayuda && hayMasDeUno && (
        <p
          className={`pointer-events-none absolute inset-x-0 bottom-24 mx-auto w-fit max-w-[90%] rounded-xl bg-slate-950/75 px-4 py-2 text-center text-[14px] text-white/85 backdrop-blur transition-opacity duration-300 ${
            controles ? "opacity-100" : "opacity-0"
          }`}
        >
          Toca a la derecha para avanzar y a la izquierda para volver
        </p>
      )}

      <div
        className={`absolute inset-x-0 bottom-0 flex justify-center p-3 transition-opacity duration-300 ${
          controles ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div
          className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-2xl bg-slate-950/80 p-1 shadow-2xl ring-1 ring-white/10 backdrop-blur [scrollbar-width:none]"
          onPointerUp={(e) => e.stopPropagation()}
          onPointerDown={() => mostrarControles()}
        >
          <BotonControl
            etiqueta="Anterior"
            onClick={volver}
            desactivado={indice === 0 && paso === 0 && !moviendo}
          >
            <IconoAnterior />
          </BotonControl>
          <span
            className="min-w-[88px] px-1 text-center text-[14px] font-semibold whitespace-nowrap text-white tabular-nums"
            data-testid="paso-presentacion"
          >
            {indicador || titulo}
          </span>
          <BotonControl
            etiqueta="Siguiente"
            onClick={avanzar}
            desactivado={ultima && !moviendo && (!docActual || paso >= totalPasos - 1)}
          >
            <IconoSiguiente />
          </BotonControl>
          {docActual && (
            <>
              <span className="mx-0.5 h-8 w-px shrink-0 bg-white/15" />
              <BotonControl
                etiqueta="Repetir el movimiento"
                onClick={otraVez}
                desactivado={paso === 0}
              >
                <IconoRepetir />
              </BotonControl>
              <BotonControl etiqueta="Todo seguido" onClick={seguido} desactivado={totalPasos < 2}>
                <IconoSeguido />
              </BotonControl>
              <BotonControl
                etiqueta={`Velocidad: ${NOMBRE_VELOCIDAD[velocidad]} (tocar para cambiar)`}
                onClick={cambiarVelocidad}
                ancho
              >
                {NOMBRE_VELOCIDAD[velocidad]}
              </BotonControl>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
