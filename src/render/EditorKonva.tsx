"use client";

import Konva from "konva";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Circle, Group, Layer, Shape, Stage, Transformer } from "react-konva";
import {
  aMetros,
  bordeDe,
  rectVisible,
  zoomEnPunto,
  type CamaraEditor,
} from "@/core/geometry/camaraEditor";
import { limitarAlCampo } from "@/core/geometry/campo";
import { simplificar } from "@/core/geometry/simplificar";
import { anclaEn, cambiosAlEditar, candidatosAncla } from "@/core/geometry/anclaje";
import { holgurasTactiles } from "@/core/geometry/tactil";
import { controlDesdeMedio, muestrear, puntoMedio, type Trazo } from "@/core/geometry/flechas";
import { curvaDesdeMedio, medioDeCarrera, muestrearCarrera } from "@/core/geometry/carrera";
import type { Vec2 } from "@/core/geometry/vec";
import { COLOR_FLECHA, ELEMENTOS, enOrdenDeDibujo, presetPorId } from "@/core/model/elementos";
import {
  TIEMPOS,
  duracionTotal,
  estadoAnimado,
  estadoDePaso,
  posicionesPorPaso,
  type EstadoAnimado,
  type PosicionAnimada,
} from "@/core/engine/animacion";
import {
  actualizarElemento,
  actualizarFlecha,
  cambiarCarrera,
  actualizarTexto,
  anadirElemento,
  actualizarZona,
  anadirDibujo,
  anadirFlecha,
  anadirZona,
  crearDibujo,
  crearElemento,
  crearFlecha,
  crearZona,
  desplazar,
  moverEnPaso,
  type Receta,
} from "@/core/model/operaciones";
import {
  dimensiones,
  factorTamano,
  marcasDe,
  type Elemento,
  type Flecha,
  type Pizarra,
  type DibujoLibre,
  type FormaZona,
  type Texto,
  type TipoFlecha,
  type Zona,
} from "@/core/model/pizarra";
import { usePizarra, ZOOM_INICIAL, type Zoom } from "@/store/pizarra";
import { compensacion, giroDeElemento, pintarContenido } from "./pintarPizarra";
import { pintarCapas, pintarEtiquetasCapas } from "./capas";
import { calcularCapas, hayCapas } from "@/core/tacticas/capas";
import { pintarCampo } from "./pintores";
import {
  cajaElemento,
  cajaTexto,
  pintarElemento,
  pintarFlecha,
  pintarTexto,
  pintarDibujo,
  pintarZona,
  trazarDibujo,
  trazarZona,
} from "./pintoresPizarra";

Konva.pixelRatio = typeof window === "undefined" ? 1 : Math.min(window.devicePixelRatio || 1, 2);

const ZOOM_MAX = 6;
/** Radio mínimo de la zona táctil en píxeles (objetivo de 44 px). */
const TACTIL_PX = 22;
const UMBRAL_TOQUE_PX = 8;
/** Holgura (px de pantalla) para pegar una flecha a un jugador al empezarla o acabarla en él. */
const HOLGURA_ANCLA_PX = 10;
/** Ángulos a los que «se pega» el giro con el tirador. */
const GIROS_IMAN = [0, 45, 90, 135, 180, 225, 270, 315];
const ESQUINAS = ["top-left", "top-right", "bottom-left", "bottom-right"];
const LADOS_Y_ESQUINAS = [
  ...ESQUINAS,
  "top-center",
  "bottom-center",
  "middle-left",
  "middle-right",
];
/** Por debajo de este tamaño en pantalla no se muestran tiradores de escalar y girar. */
const TAMANO_MIN_TIRADORES_PX = 50;

interface Props {
  ancho: number;
  alto: number;
  camara: CamaraEditor;
  alPedirTexto: (pos: Vec2) => void;
}

function limitarZoom(z: Zoom, ancho: number, alto: number): Zoom {
  const escala = Math.min(ZOOM_MAX, Math.max(1, z.escala));
  if (escala === 1) return ZOOM_INICIAL;
  return {
    escala,
    x: Math.min(0, Math.max(ancho * (1 - escala), z.x)),
    y: Math.min(0, Math.max(alto * (1 - escala), z.y)),
  };
}

function normalizarAngulo(g: number): number {
  const r = ((g % 360) + 360) % 360;
  return Math.round(r * 10) / 10;
}

export default function EditorKonva({ ancho, alto, camara, alPedirTexto }: Props) {
  const doc = usePizarra((s) => s.doc);
  const seleccion = usePizarra((s) => s.seleccion);
  const herramienta = usePizarra((s) => s.herramienta);
  const zoom = usePizarra((s) => s.zoom);
  const pasoActual = usePizarra((s) => s.pasoActual);
  const reproduciendo = usePizarra((s) => s.reproduciendo);
  const estado = useMemo(() => estadoDePaso(doc, pasoActual), [doc, pasoActual]);
  const previo = useMemo(
    () => (pasoActual > 0 ? estadoDePaso(doc, pasoActual - 1) : null),
    [doc, pasoActual],
  );
  // Capas tácticas del paso que se edita (se recalculan al mover a alguien).
  const capas = useMemo(
    () => (hayCapas(doc.capas) ? calcularCapas(doc, estado.posiciones) : null),
    [doc, estado],
  );

  const stageRef = useRef<Konva.Stage>(null);
  const capaRef = useRef<Konva.Layer>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const [dibujo, setDibujo] = useState<{ tipo: TipoFlecha; desde: Vec2; hasta: Vec2 } | null>(null);
  const [edicion, setEdicion] = useState<{ id: string; trazo: Trazo } | null>(null);
  // Curva de una carrera mientras se arrastra su asa (se guarda al soltar).
  const [curvaEdicion, setCurvaEdicion] = useState<{ id: string; curva: Vec2 } | null>(null);
  const [lapiz, setLapiz] = useState<Vec2[] | null>(null);
  const [zonaDibujo, setZonaDibujo] = useState<{
    forma: FormaZona;
    desde: Vec2;
    hasta: Vec2;
  } | null>(null);

  const toque = useRef<{ x: number; y: number; t: number; fondo: boolean } | null>(null);
  const paneo = useRef<{ inicio: Vec2; zoom0: Zoom } | null>(null);
  const punteros = useRef(new Map<number, Vec2>());
  const pellizco = useRef<{ dist: number; centro: Vec2; zoom0: Zoom } | null>(null);

  const factor = factorTamano(doc.campo);
  const px = camara.escala * zoom.escala;
  // Zona táctil ampliada solo en «Mover»; al añadir, un toque junto a otra ficha pone una nueva.
  const minM = herramienta.tipo === "mover" ? TACTIL_PX / px : 0;
  const borde = bordeDe(doc.campo);
  const holguras = useMemo(
    () =>
      holgurasTactiles(
        [
          ...[...estado.posiciones].map(([id, p]) => ({ id, x: p.x, y: p.y })),
          ...estado.textos.map(({ t }) => t),
        ],
        minM,
      ),
    [estado, minM],
  );
  const dims = dimensiones(doc.campo);
  const marcas = marcasDe(doc.campo);
  const editable = herramienta.tipo === "mover" || herramienta.tipo === "colocar";
  const objetosEscuchan = editable;

  const st = usePizarra.getState;
  const aplicar = (receta: Receta, sel?: string | null) => st().aplicar(receta, sel);

  const aMetrosPantalla = useCallback(
    (p: Vec2): Vec2 =>
      aMetros(camara, { x: (p.x - zoom.x) / zoom.escala, y: (p.y - zoom.y) / zoom.escala }),
    [camara, zoom],
  );

  const posicionPuntero = (evt: PointerEvent | MouseEvent | TouchEvent): Vec2 | null => {
    const stage = stageRef.current;
    if (!stage) return null;
    stage.setPointersPositions(evt);
    return stage.getPointerPosition();
  };

  // --- Transformer: girar y escalar el objeto seleccionado ---------------------------------
  const seleccionado = useMemo(() => {
    if (!seleccion) return null;
    const e = doc.elementos.find((x) => x.id === seleccion);
    if (e) return { clase: "elemento" as const, obj: e };
    const t = doc.textos.find((x) => x.id === seleccion);
    if (t) return { clase: "texto" as const, obj: t };
    const f = doc.flechas.find((x) => x.id === seleccion);
    if (f) return { clase: "flecha" as const, obj: f };
    const z = doc.zonas.find((x) => x.id === seleccion);
    if (z) return { clase: "zona" as const, obj: z };
    return null;
  }, [doc, seleccion]);

  useEffect(() => {
    const tr = trRef.current;
    const capa = capaRef.current;
    if (!tr || !capa) return;
    const conTransformador =
      seleccionado && seleccionado.clase !== "flecha" && editable ? seleccionado : null;
    const nodo = conTransformador ? capa.findOne(`#${conTransformador.obj.id}`) : null;
    if (nodo && conTransformador?.clase === "zona") {
      // Zonas: se estiran libremente (ancho y alto por separado) y giran.
      tr.keepRatio(false);
      tr.centeredScaling(false);
      tr.enabledAnchors(LADOS_Y_ESQUINAS);
      tr.rotateEnabled(true);
      tr.nodes([nodo]);
    } else if (nodo && conTransformador) {
      tr.keepRatio(true);
      tr.centeredScaling(true);
      const girable =
        conTransformador.clase === "texto" ||
        ELEMENTOS[(conTransformador.obj as Elemento).tipo].girable;
      // En objetos pequeños en pantalla los tiradores taparían la ficha: solo el recuadro
      // (tamaño y giro se cambian desde el panel).
      const caja = nodo.getClientRect({ skipShadow: true, skipStroke: true });
      const grande = Math.max(caja.width, caja.height) >= TAMANO_MIN_TIRADORES_PX;
      tr.enabledAnchors(grande ? ESQUINAS : []);
      tr.rotateEnabled(grande && girable);
      tr.nodes([nodo]);
    } else {
      tr.nodes([]);
    }
    tr.getLayer()?.batchDraw();
  }, [seleccionado, editable, doc, px]);

  // --- Gestos: pellizco con dos dedos y rueda --------------------------------------------
  const empezarPellizco = () => {
    const [a, b] = [...punteros.current.values()];
    if (!a || !b) return;
    stageRef.current?.find(".objeto").forEach((n) => n.isDragging() && n.stopDrag());
    trRef.current?.stopTransform();
    setDibujo(null);
    setZonaDibujo(null);
    setLapiz(null);
    toque.current = null;
    paneo.current = null;
    pellizco.current = {
      dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
      centro: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      zoom0: zoom,
    };
  };

  useEffect(() => {
    const cont = stageRef.current?.container();
    if (!cont) return;
    const rel = (e: PointerEvent): Vec2 => {
      const r = cont.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const abajo = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      punteros.current.set(e.pointerId, rel(e));
      if (punteros.current.size === 2) empezarPellizco();
    };
    const mueve = (e: PointerEvent) => {
      if (!punteros.current.has(e.pointerId)) return;
      punteros.current.set(e.pointerId, rel(e));
      const p = pellizco.current;
      const [a, b] = [...punteros.current.values()];
      if (!p || !a || !b) return;
      const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const centro = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const escala = Math.min(ZOOM_MAX, Math.max(1, (p.zoom0.escala * dist) / p.dist));
      const local = {
        x: (p.centro.x - p.zoom0.x) / p.zoom0.escala,
        y: (p.centro.y - p.zoom0.y) / p.zoom0.escala,
      };
      usePizarra
        .getState()
        .fijarZoom(
          limitarZoom(
            { escala, x: centro.x - local.x * escala, y: centro.y - local.y * escala },
            ancho,
            alto,
          ),
        );
    };
    const arriba = (e: PointerEvent) => {
      punteros.current.delete(e.pointerId);
      if (punteros.current.size < 2) pellizco.current = null;
    };
    cont.addEventListener("pointerdown", abajo, true);
    window.addEventListener("pointermove", mueve, true);
    window.addEventListener("pointerup", arriba, true);
    window.addEventListener("pointercancel", arriba, true);
    return () => {
      cont.removeEventListener("pointerdown", abajo, true);
      window.removeEventListener("pointermove", mueve, true);
      window.removeEventListener("pointerup", arriba, true);
      window.removeEventListener("pointercancel", arriba, true);
    };
    // empezarPellizco lee el zoom actual por cierre; se reinstala al cambiar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ancho, alto, zoom]);

  const alRueda = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const p = stageRef.current?.getPointerPosition();
    if (!p) return;
    const k = Math.exp(-e.evt.deltaY * (e.evt.ctrlKey ? 0.01 : 0.0015));
    const escala = Math.min(ZOOM_MAX, Math.max(1, zoom.escala * k));
    const pos = zoomEnPunto(zoom.escala, zoom, p, escala);
    usePizarra.getState().fijarZoom(limitarZoom({ escala, ...pos }, ancho, alto));
  };

  // --- Herramientas: colocar, dibujar, texto, deseleccionar y desplazar --------------------
  const alPulsar = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (pellizco.current || (e.evt.pointerType === "mouse" && e.evt.button !== 0)) return;
    const p = posicionPuntero(e.evt);
    if (!p) return;
    const fondo = e.target === e.target.getStage();
    toque.current = { x: p.x, y: p.y, t: performance.now(), fondo };
    if (herramienta.tipo === "flecha") {
      const m = aMetrosPantalla(p);
      setDibujo({ tipo: herramienta.flecha, desde: m, hasta: m });
    } else if (herramienta.tipo === "zona") {
      const m = aMetrosPantalla(p);
      setZonaDibujo({ forma: herramienta.forma, desde: m, hasta: m });
    } else if (herramienta.tipo === "lapiz") {
      setLapiz([aMetrosPantalla(p)]);
    } else if (fondo && herramienta.tipo === "mover" && zoom.escala > 1) {
      paneo.current = { inicio: p, zoom0: zoom };
    }
  };

  const alMover = (e: Konva.KonvaEventObject<PointerEvent>) => {
    if (pellizco.current) return;
    const p = posicionPuntero(e.evt);
    if (!p) return;
    if (dibujo) {
      setDibujo({ ...dibujo, hasta: aMetrosPantalla(p) });
    } else if (lapiz) {
      const m = aMetrosPantalla(p);
      const ultimo = lapiz[lapiz.length - 1]!;
      // Un punto cada ~2 px de pantalla.
      if (Math.hypot(m.x - ultimo.x, m.y - ultimo.y) * px >= 2) setLapiz([...lapiz, m]);
    } else if (zonaDibujo) {
      setZonaDibujo({ ...zonaDibujo, hasta: aMetrosPantalla(p) });
    } else if (paneo.current) {
      const { inicio, zoom0 } = paneo.current;
      usePizarra
        .getState()
        .fijarZoom(
          limitarZoom(
            { ...zoom0, x: zoom0.x + p.x - inicio.x, y: zoom0.y + p.y - inicio.y },
            ancho,
            alto,
          ),
        );
    }
  };

  const alSoltar = (e: Konva.KonvaEventObject<PointerEvent>) => {
    const p = posicionPuntero(e.evt);
    const t = toque.current;
    toque.current = null;
    paneo.current = null;
    if (lapiz) {
      const puntos = simplificar(lapiz, 1 / px);
      const largo = puntos.reduce(
        (acc, q, i) => (i ? acc + Math.hypot(q.x - puntos[i - 1]!.x, q.y - puntos[i - 1]!.y) : 0),
        0,
      );
      if (puntos.length >= 2 && largo >= 0.6 * factor) {
        const d = crearDibujo(puntos, "#ffffff", doc.pasos[pasoActual]?.id);
        aplicar(anadirDibujo(d), d.id);
      }
      setLapiz(null);
      return;
    }
    if (zonaDibujo) {
      const z = crearZona(zonaDibujo.forma, zonaDibujo.desde, zonaDibujo.hasta, factor);
      aplicar(anadirZona(z), z.id);
      setZonaDibujo(null);
      return;
    }
    if (dibujo) {
      const d = Math.hypot(dibujo.hasta.x - dibujo.desde.x, dibujo.hasta.y - dibujo.desde.y);
      if (d >= 1.2 * factor) {
        // Si empieza o acaba sobre un jugador (o el balón), se pega a él y sale de su centro.
        const cand = candidatosAncla(doc.elementos, estado.posiciones, factor);
        const desdeId = anclaEn(dibujo.desde, cand, HOLGURA_ANCLA_PX / px);
        const hastaId = anclaEn(dibujo.hasta, cand, HOLGURA_ANCLA_PX / px);
        const centro = (id: string | null, p0: Vec2) => {
          const c = cand.find((x) => x.id === id);
          return c ? { x: c.x, y: c.y } : p0;
        };
        const otroHasta = hastaId !== desdeId ? hastaId : null;
        const f = crearFlecha(
          dibujo.tipo,
          centro(desdeId, dibujo.desde),
          centro(otroHasta, dibujo.hasta),
          COLOR_FLECHA[dibujo.tipo],
          doc.pasos[pasoActual]?.id,
          { desdeId, hastaId: otroHasta },
        );
        aplicar(anadirFlecha(f), f.id);
      }
      setDibujo(null);
      return;
    }
    if (!p || !t || pellizco.current) return;
    const esToque =
      Math.hypot(p.x - t.x, p.y - t.y) < UMBRAL_TOQUE_PX && performance.now() - t.t < 700;
    if (!esToque || !t.fondo) return;
    const m = aMetrosPantalla(p);
    if (herramienta.tipo === "colocar") {
      const preset = presetPorId(herramienta.presetId);
      if (!preset) return;
      const pos = limitarAlCampo(m, dims, borde);
      const el = crearElemento(st().doc, preset, pos);
      aplicar(anadirElemento(el), el.id);
    } else if (herramienta.tipo === "texto") {
      alPedirTexto(limitarAlCampo(m, dims, borde));
    } else {
      st().seleccionar(null);
    }
  };

  // --- Render -----------------------------------------------------------------------------
  // Solo se dibuja la parte visible (en «medio campo», la otra mitad no aparece).
  const rect = rectVisible(doc.campo, doc.vista);
  const grupoCamara = {
    x: camara.x,
    y: camara.y,
    rotation: camara.rotacion,
    scaleX: camara.escala,
    scaleY: camara.escala,
    clipX: rect.x0,
    clipY: rect.y0,
    clipWidth: rect.x1 - rect.x0,
    clipHeight: rect.y1 - rect.y0,
  };

  const seleccionarObjeto = (id: string) => {
    if (editable) st().seleccionar(id);
  };

  const flechaSel = seleccionado?.clase === "flecha" ? seleccionado.obj : null;
  // Como se ve ahora (si está pegada a jugadores, con sus extremos donde están ellos).
  const flechaVista = flechaSel
    ? (estado.flechas.find((x) => x.f.id === flechaSel.id)?.f ?? flechaSel)
    : null;
  const trazoDe = (f: Flecha): Flecha =>
    edicion?.id === f.id ? { ...f, ...edicion.trazo, control: edicion.trazo.control } : f;

  return (
    <Stage
      ref={stageRef}
      width={ancho}
      height={alto}
      scaleX={zoom.escala}
      scaleY={zoom.escala}
      x={zoom.x}
      y={zoom.y}
      onPointerDown={alPulsar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onWheel={alRueda}
    >
      <Layer listening={false}>
        <Group {...grupoCamara}>
          <Shape
            perfectDrawEnabled={false}
            sceneFunc={(ctx) => pintarCampo(ctx._context, dims, px, borde, marcas)}
          />
          {capas && !reproduciendo && (
            <Shape
              name="capas-tacticas"
              perfectDrawEnabled={false}
              sceneFunc={(ctx) => pintarCapas(ctx._context, capas, px, doc.campo)}
            />
          )}
        </Group>
      </Layer>

      {reproduciendo && (
        <Reproductor
          doc={doc}
          grupoCamara={grupoCamara}
          px={px}
          rotCamara={camara.rotacion}
          alTerminar={() => {
            st().fijarReproduciendo(false);
            st().fijarPaso(doc.pasos.length - 1);
          }}
        />
      )}

      <Layer ref={capaRef} visible={!reproduciendo}>
        <Group {...grupoCamara}>
          {estado.zonas.map(({ z }) => (
            <NodoZona
              key={z.id}
              z={z}
              factor={factor}
              px={px}
              banda={Math.max(1.2 * factor, minM * 1.4)}
              escucha={herramienta.tipo === "mover"}
              alSeleccionar={seleccionarObjeto}
              alSoltar={(pos) => aplicar(actualizarZona(z.id, limitarAlCampo(pos, dims, borde)))}
              alTransformar={(c) => aplicar(actualizarZona(z.id, c))}
            />
          ))}

          {zonaDibujo && (
            <Shape
              listening={false}
              sceneFunc={(ctx) => {
                const z = crearZona(zonaDibujo.forma, zonaDibujo.desde, zonaDibujo.hasta, factor);
                const c = ctx._context;
                c.translate(z.x, z.y);
                pintarZona(c, z, factor, px);
              }}
            />
          )}

          {estado.dibujos.map(({ d }) => (
            <NodoDibujo
              key={d.id}
              d={d}
              factor={factor}
              px={px}
              banda={Math.max(1.2 * factor, minM * 1.4)}
              escucha={herramienta.tipo === "mover"}
              alSeleccionar={seleccionarObjeto}
              alSoltar={(delta) => aplicar(desplazar([d.id], delta))}
            />
          ))}

          {lapiz && lapiz.length > 1 && (
            <Shape
              listening={false}
              sceneFunc={(ctx) =>
                pintarDibujo(
                  ctx._context,
                  { puntos: lapiz, color: "#ffffff", grosor: 1 },
                  factor,
                  px,
                )
              }
            />
          )}

          {estado.flechas.map(({ f: f0 }) => {
            const f = trazoDe(f0);
            return (
              <Shape
                key={f.id}
                id={f.id}
                name="objeto"
                listening={objetosEscuchan}
                draggable={editable && !f0.desdeId && !f0.hastaId}
                perfectDrawEnabled={false}
                stroke="#000"
                strokeWidth={Math.max(2.2 * factor, minM * 1.6)}
                fillEnabled={false}
                sceneFunc={(ctx) => pintarFlecha(ctx._context, f, factor, px)}
                hitFunc={(ctx, shape) => {
                  const pts = muestrear(f, 24);
                  ctx.beginPath();
                  ctx.moveTo(pts[0]!.x, pts[0]!.y);
                  for (const q of pts.slice(1)) ctx.lineTo(q.x, q.y);
                  ctx.strokeShape(shape);
                }}
                onPointerDown={() => seleccionarObjeto(f.id)}
                onDragStart={() => seleccionarObjeto(f.id)}
                onDragEnd={(e) => {
                  const n = e.target;
                  const d = { x: n.x(), y: n.y() };
                  n.position({ x: 0, y: 0 });
                  aplicar(desplazar([f.id], d));
                }}
              />
            );
          })}

          {previo && (
            <Fantasmas
              doc={doc}
              previo={previo}
              actual={estado}
              curvaDe={(id) =>
                curvaEdicion?.id === id
                  ? curvaEdicion.curva
                  : doc.pasos[pasoActual]?.posiciones[id]?.curva
              }
              factor={factor}
              px={px}
              rotCamara={camara.rotacion}
            />
          )}

          {enOrdenDeDibujo(doc.elementos).map((el) => (
            <NodoElemento
              key={el.id}
              el={el}
              pos={estado.posiciones.get(el.id) ?? el}
              factor={factor}
              px={px}
              minM={holguras.get(el.id) ?? 0}
              rotCamara={camara.rotacion}
              escucha={objetosEscuchan}
              arrastrable={editable}
              alSeleccionar={seleccionarObjeto}
              alSoltar={(pos) =>
                aplicar(moverEnPaso(el.id, limitarAlCampo(pos, dims, borde), pasoActual))
              }
              alTransformar={(c) =>
                aplicar((p) => {
                  actualizarElemento(el.id, { escala: c.escala })(p);
                  moverEnPaso(el.id, { x: c.x, y: c.y, rotacion: c.rotacion }, pasoActual)(p);
                })
              }
            />
          ))}

          {estado.textos.map(({ t }) => (
            <NodoTexto
              key={t.id}
              t={t}
              factor={factor}
              px={px}
              minM={holguras.get(t.id) ?? 0}
              rotCamara={camara.rotacion}
              escucha={objetosEscuchan}
              arrastrable={editable}
              alSeleccionar={seleccionarObjeto}
              alSoltar={(pos) => aplicar(actualizarTexto(t.id, limitarAlCampo(pos, dims, borde)))}
              alTransformar={(c) => aplicar(actualizarTexto(t.id, c))}
            />
          ))}

          {dibujo && (
            <Shape
              listening={false}
              sceneFunc={(ctx) =>
                pintarFlecha(
                  ctx._context,
                  { ...dibujo, color: COLOR_FLECHA[dibujo.tipo] },
                  factor,
                  px,
                )
              }
            />
          )}

          {previo && seleccionado?.clase === "elemento" && herramienta.tipo === "mover" && (
            <AsaCarrera
              id={seleccionado.obj.id}
              a={previo.posiciones.get(seleccionado.obj.id)}
              b={estado.posiciones.get(seleccionado.obj.id)}
              curva={
                curvaEdicion?.id === seleccionado.obj.id
                  ? curvaEdicion.curva
                  : doc.pasos[pasoActual]?.posiciones[seleccionado.obj.id]?.curva
              }
              px={px}
              alCambiar={(curva) => setCurvaEdicion({ id: seleccionado.obj.id, curva })}
              alConfirmar={(curva) => {
                setCurvaEdicion(null);
                aplicar(cambiarCarrera(seleccionado.obj.id, pasoActual, { curva }));
              }}
            />
          )}

          {flechaSel && flechaVista && herramienta.tipo === "mover" && (
            <AsasFlecha
              f={trazoDe(flechaVista)}
              px={px}
              alCambiar={(trazo) => setEdicion({ id: flechaSel.id, trazo })}
              alConfirmar={(trazo) => {
                setEdicion(null);
                aplicar(
                  actualizarFlecha(
                    flechaSel.id,
                    cambiosAlEditar(
                      flechaSel,
                      flechaVista,
                      trazo,
                      candidatosAncla(doc.elementos, estado.posiciones, factor),
                      HOLGURA_ANCLA_PX / px,
                    ),
                  ),
                );
              }}
            />
          )}
        </Group>
        <Transformer
          ref={trRef}
          flipEnabled={false}
          rotationSnaps={GIROS_IMAN}
          rotationSnapTolerance={6}
          anchorSize={18}
          anchorCornerRadius={9}
          anchorStroke="#f59e0b"
          anchorStrokeWidth={2}
          borderStroke="#f59e0b"
          borderStrokeWidth={1.5}
          borderDash={[4, 3]}
          rotateAnchorOffset={26}
          padding={4}
          ignoreStroke
          boundBoxFunc={(viejo, nuevo) => (nuevo.width < 12 || nuevo.height < 12 ? viejo : nuevo)}
        />
      </Layer>

      {capas && !reproduciendo && (
        <Layer listening={false}>
          <Group {...grupoCamara}>
            <Shape
              perfectDrawEnabled={false}
              sceneFunc={(ctx) =>
                pintarEtiquetasCapas(
                  ctx._context,
                  capas,
                  px,
                  compensacion(camara.rotacion, true),
                  doc.campo,
                  factor,
                )
              }
            />
          </Group>
        </Layer>
      )}
    </Stage>
  );
}

interface PropsNodo<T> {
  factor: number;
  px: number;
  minM: number;
  rotCamara: number;
  escucha: boolean;
  arrastrable: boolean;
  alSeleccionar: (id: string) => void;
  alSoltar: (pos: Vec2) => void;
  alTransformar: (c: T) => void;
}

function NodoElemento({
  el,
  pos,
  factor,
  px,
  minM,
  rotCamara,
  escucha,
  arrastrable,
  alSeleccionar,
  alSoltar,
  alTransformar,
}: PropsNodo<{ escala: number; rotacion: number; x: number; y: number }> & {
  el: Elemento;
  pos: { x: number; y: number; rotacion: number };
}) {
  const def = ELEMENTOS[el.tipo];
  const giro = giroDeElemento(el, pos.rotacion, rotCamara);
  const { ancho: w, alto: h } = cajaElemento(el, factor);
  const comp = compensacion(rotCamara, def.derecho);
  const redondo = el.tipo === "jugador" || el.tipo === "balon" || el.tipo === "aro";
  return (
    <Shape
      id={el.id}
      name="objeto"
      x={pos.x}
      y={pos.y}
      width={w}
      height={h}
      offsetX={w / 2}
      offsetY={h / 2}
      rotation={giro.nodo}
      listening={escucha}
      draggable={arrastrable}
      perfectDrawEnabled={false}
      sceneFunc={(ctx) => {
        const c = ctx._context;
        c.translate(w / 2, h / 2);
        pintarElemento(c, el, factor, px, giro.perfil);
      }}
      hitFunc={(ctx, shape) => {
        ctx.beginPath();
        if (redondo) {
          ctx.arc(w / 2, h / 2, Math.max(w / 2, minM), 0, Math.PI * 2);
        } else {
          const hw = Math.max(w, 2 * minM);
          const hh = Math.max(h, 2 * minM);
          ctx.rect((w - hw) / 2, (h - hh) / 2, hw, hh);
        }
        ctx.closePath();
        ctx.fillStrokeShape(shape);
      }}
      onPointerDown={() => alSeleccionar(el.id)}
      onDragStart={() => alSeleccionar(el.id)}
      onDragEnd={(e) => alSoltar({ x: e.target.x(), y: e.target.y() })}
      onTransformEnd={(e) => {
        const n = e.target;
        const s = n.scaleX();
        n.scaleX(1);
        n.scaleY(1);
        alTransformar({
          escala: Math.min(5, Math.max(0.3, el.escala * s)),
          rotacion: def.girable ? normalizarAngulo(n.rotation() - comp) : pos.rotacion,
          x: n.x(),
          y: n.y(),
        });
      }}
    />
  );
}

function NodoTexto({
  t,
  factor,
  px,
  minM,
  rotCamara,
  escucha,
  arrastrable,
  alSeleccionar,
  alSoltar,
  alTransformar,
}: PropsNodo<{ escala: number; rotacion: number; x: number; y: number }> & { t: Texto }) {
  const { ancho: w, alto: h } = cajaTexto(t, factor);
  const comp = compensacion(rotCamara, true);
  return (
    <Shape
      id={t.id}
      name="objeto"
      x={t.x}
      y={t.y}
      width={w}
      height={h}
      offsetX={w / 2}
      offsetY={h / 2}
      rotation={t.rotacion + comp}
      listening={escucha}
      draggable={arrastrable}
      perfectDrawEnabled={false}
      sceneFunc={(ctx) => {
        const c = ctx._context;
        c.translate(w / 2, h / 2);
        pintarTexto(c, t, factor, px);
      }}
      hitFunc={(ctx, shape) => {
        const hw = Math.max(w, 2 * minM);
        const hh = Math.max(h, 2 * minM);
        ctx.beginPath();
        ctx.rect((w - hw) / 2, (h - hh) / 2, hw, hh);
        ctx.closePath();
        ctx.fillStrokeShape(shape);
      }}
      onPointerDown={() => alSeleccionar(t.id)}
      onDragStart={() => alSeleccionar(t.id)}
      onDragEnd={(e) => alSoltar({ x: e.target.x(), y: e.target.y() })}
      onTransformEnd={(e) => {
        const n = e.target;
        const s = n.scaleX();
        n.scaleX(1);
        n.scaleY(1);
        alTransformar({
          escala: Math.min(5, Math.max(0.3, t.escala * s)),
          rotacion: normalizarAngulo(n.rotation() - comp),
          x: n.x(),
          y: n.y(),
        });
      }}
    />
  );
}

/** Asas para mover los extremos de una flecha y curvarla desde el medio. */
function AsasFlecha({
  f,
  px,
  alCambiar,
  alConfirmar,
}: {
  f: Trazo;
  px: number;
  alCambiar: (t: Trazo) => void;
  alConfirmar: (t: Trazo) => void;
}) {
  const r = 9 / px;
  const rHit = TACTIL_PX / px;
  // Flecha al empezar a arrastrar un asa: todo se calcula desde ella y la posición del asa.
  const base = useRef<Trazo | null>(null);
  const medio = puntoMedio(f);

  const calcular = (clave: "desde" | "hasta" | "medio", p: Vec2, t: Trazo): Trazo =>
    clave === "medio"
      ? { ...t, control: controlDesdeMedio(t.desde, t.hasta, p) }
      : { ...t, [clave]: p };

  const asa = (clave: "desde" | "hasta" | "medio", pos: Vec2) => (
    <Circle
      key={clave}
      name={`asa-${clave}`}
      x={pos.x}
      y={pos.y}
      radius={r}
      fill={clave === "medio" ? "#f59e0b" : "#ffffff"}
      stroke={clave === "medio" ? "#ffffff" : "#f59e0b"}
      strokeWidth={2.5 / px}
      draggable
      hitFunc={(ctx, shape) => {
        ctx.beginPath();
        ctx.arc(0, 0, rHit, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStrokeShape(shape);
      }}
      onDragStart={() => {
        base.current = f;
      }}
      onDragMove={(e) => {
        if (base.current)
          alCambiar(calcular(clave, { x: e.target.x(), y: e.target.y() }, base.current));
      }}
      onDragEnd={(e) => {
        if (base.current)
          alConfirmar(calcular(clave, { x: e.target.x(), y: e.target.y() }, base.current));
        base.current = null;
      }}
    />
  );

  return (
    <>
      {asa("medio", medio)}
      {asa("desde", f.desde)}
      {asa("hasta", f.hasta)}
    </>
  );
}

/**
 * Dónde estaba cada elemento en el paso anterior (semitransparente) y la trayectoria hasta su
 * posición actual, para ver el movimiento al editar un paso.
 */
/**
 * Asa para curvar la carrera del elemento seleccionado hasta el paso actual (solo si se mueve en
 * este paso): se arrastra el punto medio del recorrido, como el de una flecha.
 */
function AsaCarrera({
  id,
  a,
  b,
  curva,
  px,
  alCambiar,
  alConfirmar,
}: {
  id: string;
  a: PosicionAnimada | undefined;
  b: PosicionAnimada | undefined;
  curva: Vec2 | undefined;
  px: number;
  alCambiar: (c: Vec2) => void;
  alConfirmar: (c: Vec2) => void;
}) {
  if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) < 0.3) return null;
  const m = medioDeCarrera(a, b, curva);
  const rHit = TACTIL_PX / px;
  return (
    <Circle
      key={id}
      name="asa-carrera"
      x={m.x}
      y={m.y}
      radius={8 / px}
      fill="#f59e0b"
      stroke="#ffffff"
      strokeWidth={2.5 / px}
      draggable
      hitFunc={(ctx, shape) => {
        ctx.beginPath();
        ctx.arc(0, 0, rHit, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStrokeShape(shape);
      }}
      onDragMove={(e) => alCambiar(curvaDesdeMedio(a, b, { x: e.target.x(), y: e.target.y() }))}
      onDragEnd={(e) => alConfirmar(curvaDesdeMedio(a, b, { x: e.target.x(), y: e.target.y() }))}
    />
  );
}

function Fantasmas({
  doc,
  previo,
  actual,
  curvaDe,
  factor,
  px,
  rotCamara,
}: {
  doc: Pizarra;
  previo: EstadoAnimado;
  actual: EstadoAnimado;
  curvaDe: (id: string) => Vec2 | undefined;
  factor: number;
  px: number;
  rotCamara: number;
}) {
  const movidos: Array<{ el: Elemento; a: PosicionAnimada; b: PosicionAnimada }> = [];
  for (const el of enOrdenDeDibujo(doc.elementos)) {
    const a = previo.posiciones.get(el.id);
    const b = actual.posiciones.get(el.id);
    if (
      a &&
      b &&
      (Math.hypot(b.x - a.x, b.y - a.y) > 0.05 || Math.abs(b.rotacion - a.rotacion) > 0.5)
    ) {
      movidos.push({ el, a, b });
    }
  }
  if (movidos.length === 0) return null;
  return (
    <Shape
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(ctx) => {
        const c = ctx._context;
        for (const { el, a, b } of movidos) {
          // Trayectoria.
          c.save();
          c.setLineDash([0.9 * factor, 0.7 * factor]);
          c.lineWidth = Math.max(0.18 * factor, 1.5 / px);
          c.strokeStyle = "rgba(255,255,255,0.7)";
          c.beginPath();
          const pts = muestrearCarrera(a, b, curvaDe(el.id));
          c.moveTo(pts[0]!.x, pts[0]!.y);
          for (const q of pts.slice(1)) c.lineTo(q.x, q.y);
          c.stroke();
          c.restore();
          // Fantasma.
          const giro = giroDeElemento(el, a.rotacion, rotCamara);
          c.save();
          c.globalAlpha = 0.35;
          c.translate(a.x, a.y);
          c.rotate((giro.nodo * Math.PI) / 180);
          pintarElemento(c, el, factor, px, giro.perfil);
          c.restore();
        }
      }}
    />
  );
}

/** Capa de reproducción: pinta la animación completa con el mismo motor que el vídeo. */
function Reproductor({
  doc,
  grupoCamara,
  px,
  rotCamara,
  alTerminar,
}: {
  doc: Pizarra;
  grupoCamara: Record<string, number>;
  px: number;
  rotCamara: number;
  alTerminar: () => void;
}) {
  const forma = useRef<Konva.Shape>(null);
  const estadoRef = useRef<EstadoAnimado | null>(null);
  const terminar = useRef(alTerminar);
  useEffect(() => {
    terminar.current = alTerminar;
  });
  useEffect(() => {
    const porPaso = posicionesPorPaso(doc);
    const total = duracionTotal(doc);
    let raf = 0;
    let inicio: number | null = null;
    const paso = (ahora: number) => {
      inicio ??= ahora;
      const t = (ahora - inicio) / 1000;
      estadoRef.current = estadoAnimado(doc, Math.min(t, total), TIEMPOS, porPaso);
      forma.current?.getLayer()?.batchDraw();
      if (t >= total) {
        terminar.current();
        return;
      }
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [doc]);
  return (
    <Layer listening={false}>
      <Group {...grupoCamara}>
        <Shape
          ref={forma}
          perfectDrawEnabled={false}
          sceneFunc={(ctx) => {
            const e = estadoRef.current ?? estadoDePaso(doc, 0);
            pintarContenido(ctx._context, doc, e, px, rotCamara);
          }}
        />
      </Group>
    </Layer>
  );
}

/** Zona: se dibuja con relleno, pero solo se selecciona tocando su borde (para poder colocar dentro). */
function NodoZona({
  z,
  factor,
  px,
  banda,
  escucha,
  alSeleccionar,
  alSoltar,
  alTransformar,
}: {
  z: Zona;
  factor: number;
  px: number;
  banda: number;
  escucha: boolean;
  alSeleccionar: (id: string) => void;
  alSoltar: (pos: Vec2) => void;
  alTransformar: (c: {
    ancho: number;
    alto: number;
    x: number;
    y: number;
    rotacion: number;
  }) => void;
}) {
  const w = z.ancho;
  const h = z.alto;
  return (
    <Shape
      id={z.id}
      name="objeto"
      x={z.x}
      y={z.y}
      width={w}
      height={h}
      offsetX={w / 2}
      offsetY={h / 2}
      rotation={z.rotacion}
      listening={escucha}
      draggable={escucha}
      perfectDrawEnabled={false}
      stroke="#000"
      strokeWidth={banda}
      fillEnabled={false}
      sceneFunc={(ctx) => {
        const c = ctx._context;
        c.translate(w / 2, h / 2);
        pintarZona(c, z, factor, px);
      }}
      hitFunc={(ctx, shape) => {
        const c = ctx._context;
        c.save();
        c.translate(w / 2, h / 2);
        trazarZona(c, z);
        c.restore();
        ctx.strokeShape(shape);
      }}
      onPointerDown={() => alSeleccionar(z.id)}
      onDragStart={() => alSeleccionar(z.id)}
      onDragEnd={(e) => alSoltar({ x: e.target.x(), y: e.target.y() })}
      onTransformEnd={(e) => {
        const n = e.target;
        const sx = n.scaleX();
        const sy = n.scaleY();
        n.scaleX(1);
        n.scaleY(1);
        alTransformar({
          ancho: Math.max(0.5, w * sx),
          alto: Math.max(0.5, h * sy),
          x: n.x(),
          y: n.y(),
          rotacion: normalizarAngulo(n.rotation()),
        });
      }}
    />
  );
}

/** Trazo a mano alzada: se selecciona tocando la línea y se mueve arrastrándola. */
function NodoDibujo({
  d,
  factor,
  px,
  banda,
  escucha,
  alSeleccionar,
  alSoltar,
}: {
  d: DibujoLibre;
  factor: number;
  px: number;
  banda: number;
  escucha: boolean;
  alSeleccionar: (id: string) => void;
  alSoltar: (delta: Vec2) => void;
}) {
  return (
    <Shape
      id={d.id}
      name="objeto"
      listening={escucha}
      draggable={escucha}
      perfectDrawEnabled={false}
      stroke="#000"
      strokeWidth={banda}
      fillEnabled={false}
      sceneFunc={(ctx) => pintarDibujo(ctx._context, d, factor, px)}
      hitFunc={(ctx, shape) => {
        trazarDibujo(ctx._context, d.puntos);
        ctx.strokeShape(shape);
      }}
      onPointerDown={() => alSeleccionar(d.id)}
      onDragStart={() => alSeleccionar(d.id)}
      onDragEnd={(e) => {
        const n = e.target;
        const delta = { x: n.x(), y: n.y() };
        n.position({ x: 0, y: 0 });
        alSoltar(delta);
      }}
    />
  );
}
