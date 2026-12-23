"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { duracionTotal } from "@/core/engine/animacion";
import {
  bordeDe,
  camaraEditor,
  orientacionEfectiva,
  rectVisible,
  type OrientacionEfectiva,
} from "@/core/geometry/camaraEditor";
import type { Vec2 } from "@/core/geometry/vec";
import {
  actualizarFicha,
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
import { resolucionesPara } from "@/export/configuracion";
import {
  aNombreDeArchivo,
  compartir,
  descargar,
  nombreArchivo,
  puedeCompartir,
} from "@/export/guardar";
import { instalarBloqueoGestos } from "@/input/bloqueoGestos";
import { accionDeTecla, empujonEnMetros } from "@/input/teclado";
import EditorKonva from "@/render/EditorKonva";
import { crearMiniatura } from "@/render/miniatura";
import { exportarEjercicio } from "../archivoEjercicio";
import { DialogoAnadirSistema, DialogoGuardarPlantilla } from "./DialogosPlantilla";
import { crearPintorVideo, exportarImagen, tamanoParaVista } from "@/render/pintarPizarra";
import { cajaTexto } from "@/render/pintoresPizarra";
import { iniciarAutoguardado } from "@/storage/autoguardado";
import { useExportacion } from "@/store/exportacion";
import { usePizarra, ZOOM_INICIAL } from "@/store/pizarra";
import { Boton } from "../Boton";
import { DialogoExportacion } from "../DialogoExportacion";
import { navegar } from "../rutas";
import { useTamano } from "../useTamano";
import { BarraPasos } from "./BarraPasos";
import { BarraSuperior } from "./BarraSuperior";
import { DialogoFicha } from "./DialogoFicha";
import { DialogoTexto } from "./DialogoTexto";
import { Paleta, type Categoria } from "./Paleta";
import { PanelSeleccion } from "./PanelSeleccion";
import { Pista } from "./Pista";
import { DialogoAsistente } from "./DialogoAsistente";
import { IconoAsistente } from "../iconos";
import { SelectorCampo } from "./SelectorCampo";
import { Presentacion } from "../presentacion/Presentacion";

const HOLGURA = 8;
/** Franja reservada encima de la paleta para el panel de selección o la pista. */
const ALTO_FILA_PANEL = 60;
const FPS_VIDEO = 30;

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

export default function EditorApp({ id }: { id: string }) {
  const doc = usePizarra((s) => s.doc);
  const cargada = usePizarra((s) => s.cargada);
  const noEncontrada = usePizarra((s) => s.noEncontrada);
  const seleccion = usePizarra((s) => s.seleccion);
  const herramienta = usePizarra((s) => s.herramienta);
  const reproduciendo = usePizarra((s) => s.reproduciendo);
  const [categoria, setCategoria] = useState<Categoria>("jugadores");
  const [selectorCampo, setSelectorCampo] = useState(false);
  const [asistente, setAsistente] = useState(false);
  const [ficha, setFicha] = useState(false);
  const [dialogoTexto, setDialogoTexto] = useState<DialogoTextoAbierto>(null);
  const [aviso, setAviso] = useState<{ texto: string; deshacer?: boolean } | null>(null);
  const [plantilla, setPlantilla] = useState<"guardar" | "anadir" | null>(null);
  const [presentando, setPresentando] = useState(false);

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

  useEffect(() => iniciarAutoguardado(id, crearMiniatura), [id]);
  useEffect(() => instalarBloqueoGestos(), []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.deshacer ? 5000 : 2600);
    return () => clearTimeout(t);
  }, [aviso]);

  const alVaciar = useCallback(() => {
    const s = usePizarra.getState();
    if (estaVacia(s.doc) && s.doc.pasos.length === 1) return;
    s.aplicar(vaciar, null);
    s.fijarPaso(0);
    setAviso({ texto: "Pizarra vaciada", deshacer: true });
  }, []);

  const alExportarImagen = useCallback(async () => {
    const s = usePizarra.getState();
    try {
      const blob = await exportarImagen(s.doc, orientacion, s.pasoActual);
      const prefijo = aNombreDeArchivo(s.doc.nombre);
      const sufijo = s.doc.pasos.length > 1 ? `-paso${s.pasoActual + 1}` : "";
      const archivo = new File([blob], nombreArchivo(new Date(), "png", prefijo + sufijo), {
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

  const alExportarVideo = useCallback(() => {
    const s = usePizarra.getState();
    if (s.doc.pasos.length < 2) {
      setAviso({ texto: "Añade al menos un paso más para hacer un vídeo" });
      return;
    }
    s.fijarReproduciendo(false);
    const { aspecto } = tamanoParaVista(s.doc, orientacion, 1000);
    void useExportacion.getState().exportar(crearPintorVideo(s.doc, orientacion), {
      duracionS: duracionTotal(s.doc),
      fps: FPS_VIDEO,
      resoluciones: resolucionesPara(aspecto),
      prefijo: aNombreDeArchivo(s.doc.nombre),
    });
  }, [orientacion]);

  // Atajos de teclado (portátil).
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      const destino = e.target as HTMLElement | null;
      if (destino && (destino.tagName === "INPUT" || destino.tagName === "TEXTAREA")) return;
      if (document.querySelector('[role="dialog"]')) return;
      const accion = accionDeTecla(e);
      if (!accion) return;
      const s = usePizarra.getState();
      e.preventDefault();
      if (s.reproduciendo && accion.tipo !== "reproducir" && accion.tipo !== "escape") return;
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
            const { receta, nuevos } = duplicar(s.doc, [s.seleccion], { x: f, y: f }, s.pasoActual);
            s.aplicar(receta, nuevos[0] ?? null);
          }
          return;
        case "escape":
          if (s.reproduciendo) s.fijarReproduciendo(false);
          else if (s.herramienta.tipo !== "mover") s.fijarHerramienta({ tipo: "mover" });
          else s.seleccionar(null);
          return;
        case "mover":
          return s.fijarHerramienta({ tipo: "mover" });
        case "reproducir":
          if (s.doc.pasos.length > 1) s.fijarReproduciendo(!s.reproduciendo);
          return;
        case "empujar":
          if (s.seleccion) {
            const paso = 0.5 * factorTamano(s.doc.campo);
            s.aplicar(
              desplazar(
                [s.seleccion],
                empujonEnMetros(accion.dx, accion.dy, orientacion === "vertical", paso),
                s.pasoActual,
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

  if (noEncontrada) {
    return (
      <div className="fixed inset-0 grid place-items-center bg-fondo p-6 text-center text-white">
        <div className="flex flex-col items-center gap-4">
          <p className="text-lg">Este ejercicio no está guardado en este dispositivo.</p>
          <Boton variante="principal" onClick={() => navegar({ vista: "biblioteca" })}>
            Ir a mis ejercicios
          </Boton>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={refContenedor}
      className="fixed inset-0 overflow-hidden touch-none select-none"
      style={{ background: "#0e1116" }}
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
        <div className="grid h-full place-items-center text-white/70">Cargando ejercicio…</div>
      )}

      <div
        ref={refSuperior}
        className="pointer-events-none absolute inset-x-0 top-0 flex justify-center px-2"
        style={{ paddingTop: `calc(${HOLGURA}px + env(safe-area-inset-top))` }}
      >
        <div className="w-full max-w-[1100px]">
          <BarraSuperior
            alVolver={() => navegar({ vista: "biblioteca" })}
            alAbrirFicha={() => setFicha(true)}
            alAbrirCampo={() => setSelectorCampo(true)}
            alExportarImagen={() => void alExportarImagen()}
            alExportarVideo={alExportarVideo}
            alVaciar={alVaciar}
            alGuardarPlantilla={() => setPlantilla("guardar")}
            alAnadirSistema={() => setPlantilla("anadir")}
            alExportarArchivo={() =>
              void exportarEjercicio(usePizarra.getState().doc).then(
                (t) => t && setAviso({ texto: t }),
              )
            }
            alPresentar={() => {
              const s = usePizarra.getState();
              if (s.reproduciendo) s.fijarReproduciendo(false);
              setPresentando(true);
            }}
          />
        </div>
      </div>

      <div
        className="pointer-events-none absolute inset-x-0 flex flex-col-reverse items-center gap-2 px-2"
        style={{ bottom: altoInferior + 4, minHeight: ALTO_FILA_PANEL }}
      >
        {!reproduciendo &&
          (seleccion ? (
            <PanelSeleccion
              alEditarTexto={(idTexto) => setDialogoTexto({ modo: "editar", id: idTexto })}
            />
          ) : herramienta.tipo !== "mover" ? (
            <Pista />
          ) : (
            estaVacia(doc) &&
            doc.pasos.length === 1 && (
              <button
                type="button"
                onClick={() => setAsistente(true)}
                className="pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-slate-950/88 px-4 text-[14px] font-semibold text-white shadow-xl ring-1 ring-white/10 backdrop-blur active:bg-slate-800"
              >
                <IconoAsistente />
                Empezar con el asistente
              </button>
            )
          ))}
        {aviso && (
          <div
            role="status"
            className="pointer-events-auto flex items-center gap-2 rounded-full bg-slate-800/95 text-white ring-1 ring-white/15 backdrop-blur py-1 pr-1 pl-4 text-[14px] font-semibold shadow-lg"
          >
            <span className="py-1.5">{aviso.texto}</span>
            {aviso.deshacer && (
              <button
                type="button"
                className="h-9 rounded-full bg-white/10 px-3 hover:bg-white/15 active:bg-white/20"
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
        className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-1.5 px-2"
        style={{ paddingBottom: `calc(${HOLGURA}px + env(safe-area-inset-bottom))` }}
      >
        <BarraPasos />
        <div
          className={reproduciendo ? "pointer-events-none w-full opacity-40 sm:w-auto" : "contents"}
        >
          <Paleta
            categoria={categoria}
            alCambiarCategoria={setCategoria}
            alAbrirAsistente={() => setAsistente(true)}
          />
        </div>
      </div>

      {selectorCampo && <SelectorCampo alCerrar={() => setSelectorCampo(false)} />}
      {presentando && <Presentacion doc={doc} alSalir={() => setPresentando(false)} />}
      {plantilla === "guardar" && (
        <DialogoGuardarPlantilla
          alCerrar={() => setPlantilla(null)}
          alGuardada={(texto) => {
            setPlantilla(null);
            setAviso({ texto });
          }}
        />
      )}
      {plantilla === "anadir" && (
        <DialogoAnadirSistema
          alCerrar={() => setPlantilla(null)}
          alAnadido={(texto) => {
            setPlantilla(null);
            setAviso({ texto, deshacer: true });
          }}
        />
      )}
      {asistente && (
        <DialogoAsistente
          alCerrar={() => setAsistente(false)}
          alCreado={(avisos) => {
            setAsistente(false);
            setAviso({ texto: avisos[0] ?? "Colocado con el asistente", deshacer: true });
          }}
        />
      )}
      {ficha && (
        <DialogoFicha
          modo="editar"
          inicial={{
            tipo: doc.tipo,
            nombre: doc.nombre,
            descripcion: doc.descripcion,
            campo: doc.campo.tipo,
            medidas: { largo: doc.campo.largo, ancho: doc.campo.ancho },
          }}
          alCerrar={() => setFicha(false)}
          alAceptar={(d) =>
            usePizarra
              .getState()
              .aplicar(
                actualizarFicha({ nombre: d.nombre, descripcion: d.descripcion, tipo: d.tipo }),
              )
          }
        />
      )}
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
      <DialogoExportacion />
    </div>
  );
}
