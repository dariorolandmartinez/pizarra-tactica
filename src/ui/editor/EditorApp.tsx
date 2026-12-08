"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  bordeDe,
  camaraEditor,
  orientacionEfectiva,
  rectVisible,
  type OrientacionEfectiva,
} from "@/core/geometry/camaraEditor";
import type { Vec2 } from "@/core/geometry/vec";
import {
  actualizarTexto,
  anadirTexto,
  borrar,
  crearTexto,
  desplazar,
  duplicar,
  estaVacia,
  vaciar,
} from "@/core/model/operaciones";
import { factorTamano, type Texto } from "@/core/model/pizarra";
import { compartir, descargar, nombreArchivo, puedeCompartir } from "@/export/guardar";
import { instalarBloqueoGestos } from "@/input/bloqueoGestos";
import { accionDeTecla, empujonEnMetros } from "@/input/teclado";
import EditorKonva from "@/render/EditorKonva";
import { exportarImagen } from "@/render/pintarPizarra";
import { COLORES } from "@/render/pintores";
import { cajaTexto } from "@/render/pintoresPizarra";
import { iniciarAutoguardado } from "@/storage/autoguardado";
import { usePizarra, ZOOM_INICIAL } from "@/store/pizarra";
import { useTamano } from "../useTamano";
import { BarraSuperior } from "./BarraSuperior";
import { DialogoTexto } from "./DialogoTexto";
import { Paleta, type Categoria } from "./Paleta";
import { PanelSeleccion } from "./PanelSeleccion";
import { Pista } from "./Pista";
import { SelectorCampo } from "./SelectorCampo";

const HOLGURA = 8;
/** Franja reservada encima de la paleta para el panel de selección o la pista. */
const ALTO_FILA_PANEL = 60;

/** Mueve un texto nuevo lo justo para que no se salga del campo por los lados. */
function encajarTexto(t: Texto, orientacion: OrientacionEfectiva): Texto {
  const { campo } = usePizarra.getState().doc;
  const borde = bordeDe(campo);
  const { ancho } = cajaTexto(t, factorTamano(campo));
  const lim = (v: number, max: number) =>
    ancho / 2 > max / 2 + borde
      ? max / 2
      : Math.min(max + borde - ancho / 2, Math.max(-borde + ancho / 2, v));
  return orientacion === "horizontal"
    ? { ...t, x: lim(t.x, campo.largo) }
    : { ...t, y: lim(t.y, campo.ancho) };
}

type DialogoTextoAbierto = { modo: "nuevo"; pos: Vec2 } | { modo: "editar"; id: string } | null;

export default function EditorApp() {
  const doc = usePizarra((s) => s.doc);
  const cargada = usePizarra((s) => s.cargada);
  const seleccion = usePizarra((s) => s.seleccion);
  const herramienta = usePizarra((s) => s.herramienta);
  const [categoria, setCategoria] = useState<Categoria>("jugadores");
  const [selectorCampo, setSelectorCampo] = useState(false);
  const [dialogoTexto, setDialogoTexto] = useState<DialogoTextoAbierto>(null);
  const [aviso, setAviso] = useState<{ texto: string; deshacer?: boolean } | null>(null);

  const [refContenedor, { ancho, alto }] = useTamano<HTMLDivElement>();
  const [refSuperior, { alto: altoSuperior }] = useTamano<HTMLDivElement>();
  const [refInferior, { alto: altoInferior }] = useTamano<HTMLDivElement>();

  const reservado = useMemo(
    () => ({
      arriba: altoSuperior + HOLGURA,
      abajo: altoInferior + ALTO_FILA_PANEL + HOLGURA,
      izquierda: HOLGURA,
      derecha: HOLGURA,
    }),
    [altoSuperior, altoInferior],
  );
  const rect = useMemo(() => rectVisible(doc.campo, doc.vista), [doc.campo, doc.vista]);
  const orientacion = orientacionEfectiva(
    doc.orientacion,
    ancho - reservado.izquierda - reservado.derecha,
    alto - reservado.arriba - reservado.abajo,
    rect,
  );
  const camara = useMemo(
    () => camaraEditor(rect, orientacion, ancho, alto, reservado),
    [rect, orientacion, ancho, alto, reservado],
  );

  // Al cambiar el encuadre base (girar el móvil, redimensionar) se quita el zoom del usuario.
  useEffect(() => {
    usePizarra.getState().fijarZoom(ZOOM_INICIAL);
  }, [orientacion, ancho, alto]);

  useEffect(() => iniciarAutoguardado(), []);
  useEffect(() => instalarBloqueoGestos(), []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.deshacer ? 5000 : 2200);
    return () => clearTimeout(t);
  }, [aviso]);

  const alVaciar = useCallback(() => {
    const s = usePizarra.getState();
    if (estaVacia(s.doc)) return;
    s.aplicar(vaciar, null);
    setAviso({ texto: "Pizarra vaciada", deshacer: true });
  }, []);

  const alExportarImagen = useCallback(async () => {
    const s = usePizarra.getState();
    try {
      const blob = await exportarImagen(s.doc, orientacion);
      const archivo = new File([blob], nombreArchivo(new Date(), "png", "pizarra"), {
        type: "image/png",
      });
      const tactil = window.matchMedia("(pointer: coarse)").matches;
      if (tactil && puedeCompartir(archivo)) {
        try {
          await compartir(archivo);
          return;
        } catch {
          // Si compartir falla, se descarga.
        }
      }
      descargar(archivo, archivo.name);
      setAviso({ texto: "Imagen guardada en Descargas" });
    } catch {
      setAviso({ texto: "No se pudo crear la imagen" });
    }
  }, [orientacion]);

  // Atajos de teclado (portátil).
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const destino = e.target as HTMLElement | null;
      if (destino && (destino.tagName === "INPUT" || destino.tagName === "TEXTAREA")) return;
      const accion = accionDeTecla(e);
      if (!accion) return;
      const s = usePizarra.getState();
      e.preventDefault();
      switch (accion.tipo) {
        case "deshacer":
          return s.deshacer();
        case "rehacer":
          return s.rehacer();
        case "borrar":
          if (s.seleccion) s.aplicar(borrar([s.seleccion]), null);
          return;
        case "duplicar":
          if (s.seleccion) {
            const f = factorTamano(s.doc.campo) * 2.5;
            const { receta, nuevos } = duplicar(s.doc, [s.seleccion], { x: f, y: f });
            s.aplicar(receta, nuevos[0] ?? null);
          }
          return;
        case "escape":
          if (s.herramienta.tipo !== "mover") s.fijarHerramienta({ tipo: "mover" });
          else s.seleccionar(null);
          return;
        case "mover":
          return s.fijarHerramienta({ tipo: "mover" });
        case "empujar":
          if (s.seleccion) {
            const paso = 0.5 * factorTamano(s.doc.campo);
            s.aplicar(
              desplazar(
                [s.seleccion],
                empujonEnMetros(accion.dx, accion.dy, orientacion === "vertical", paso),
              ),
            );
          }
          return;
      }
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [orientacion]);

  const textoEnEdicion =
    dialogoTexto?.modo === "editar" ? doc.textos.find((t) => t.id === dialogoTexto.id) : undefined;

  return (
    <div
      ref={refContenedor}
      className="fixed inset-0 overflow-hidden touch-none select-none"
      style={{ background: COLORES.exterior }}
      data-testid="editor"
    >
      {cargada && ancho > 0 && alto > 0 ? (
        <EditorKonva
          ancho={ancho}
          alto={alto}
          camara={camara}
          alPedirTexto={(pos) => setDialogoTexto({ modo: "nuevo", pos })}
        />
      ) : (
        <div className="grid h-full place-items-center text-white/70">Cargando pizarra…</div>
      )}

      <div
        ref={refSuperior}
        className="pointer-events-none absolute inset-x-0 top-0 flex justify-center px-2"
        style={{ paddingTop: `calc(${HOLGURA}px + env(safe-area-inset-top))` }}
      >
        <div className="w-full max-w-[1100px]">
          <BarraSuperior
            alAbrirCampo={() => setSelectorCampo(true)}
            alExportarImagen={() => void alExportarImagen()}
            alVaciar={alVaciar}
          />
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 flex flex-col-reverse items-center gap-2 px-2"
        style={{ bottom: altoInferior + 4, minHeight: ALTO_FILA_PANEL }}
      >
        {seleccion ? (
          <PanelSeleccion alEditarTexto={(id) => setDialogoTexto({ modo: "editar", id })} />
        ) : (
          herramienta.tipo !== "mover" && <Pista />
        )}
        {aviso && (
          <div
            role="status"
            className="pointer-events-auto flex items-center gap-2 rounded-full bg-emerald-500 py-1 pr-1 pl-4 text-[14px] font-semibold text-slate-950 shadow-lg"
          >
            {aviso.texto}
            {aviso.deshacer && (
              <button
                type="button"
                className="h-9 rounded-full bg-slate-950/15 px-3 active:bg-slate-950/25"
                onClick={() => {
                  usePizarra.getState().deshacer();
                  setAviso(null);
                }}
              >
                Deshacer
              </button>
            )}
          </div>
        )}
      </div>

      <div
        ref={refInferior}
        className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-2"
        style={{ paddingBottom: `calc(${HOLGURA}px + env(safe-area-inset-bottom))` }}
      >
        <Paleta categoria={categoria} alCambiarCategoria={setCategoria} />
      </div>

      {selectorCampo && <SelectorCampo alCerrar={() => setSelectorCampo(false)} />}
      {dialogoTexto && (
        <DialogoTexto
          titulo={dialogoTexto.modo === "nuevo" ? "Añadir texto" : "Editar texto"}
          inicial={textoEnEdicion?.texto ?? ""}
          alCerrar={() => setDialogoTexto(null)}
          alAceptar={(texto) => {
            const s = usePizarra.getState();
            if (dialogoTexto.modo === "nuevo") {
              const t = encajarTexto(crearTexto(texto, dialogoTexto.pos), orientacion);
              s.aplicar(anadirTexto(t), t.id);
            } else {
              s.aplicar(actualizarTexto(dialogoTexto.id, { texto }));
            }
          }}
        />
      )}
    </div>
  );
}
