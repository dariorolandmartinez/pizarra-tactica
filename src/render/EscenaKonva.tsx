"use client";

import Konva from "konva";
import { useCallback, useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { Layer, Shape, Stage } from "react-konva";
import { limitarAlCampo, type Camara, type DimensionesCampo } from "@/core/geometry/campo";
import type { Vec2 } from "@/core/geometry/vec";
import type { Ficha, Posiciones } from "@/core/model/prototipo";
import type { ResumenArrastre } from "@/diagnostico/informe";
import { MedidorFps } from "@/diagnostico/medidorFps";
import { pintarCampo, pintarFicha, radioTactil } from "./pintores";

// Nitidez sin disparar el coste en pantallas de densidad 3: como mucho 2 píxeles por píxel CSS.
Konva.pixelRatio = typeof window === "undefined" ? 1 : Math.min(window.devicePixelRatio || 1, 2);

export interface EscenaKonvaHandle {
  /** Mueve los nodos directamente, sin pasar por React (reproducción a 60 fps). */
  aplicarPosiciones: (p: Posiciones) => void;
}

interface Props {
  ref?: Ref<EscenaKonvaHandle>;
  ancho: number;
  alto: number;
  camara: Camara;
  dims: DimensionesCampo;
  bordeM: number;
  fichas: readonly Ficha[];
  posiciones: Posiciones;
  bloqueada: boolean;
  alMover: (id: string, p: Vec2) => void;
  alPuntero?: (tipo: string) => void;
  alFpsAhora?: (fps: number | null) => void;
  alTerminarArrastre?: (r: ResumenArrastre) => void;
}

interface Medicion {
  activos: number;
  maxSimultaneos: number;
  medidor: MedidorFps | null;
  redibujos: number;
  inicio: number;
  raf: number;
  ultimoAviso: number;
}

function tipoDePuntero(evt: Event): string {
  if (typeof PointerEvent !== "undefined" && evt instanceof PointerEvent)
    return evt.pointerType || "?";
  if (typeof TouchEvent !== "undefined" && evt instanceof TouchEvent) return "touch";
  return "mouse";
}

export default function EscenaKonva({
  ref,
  ancho,
  alto,
  camara,
  dims,
  bordeM,
  fichas,
  posiciones,
  bloqueada,
  alMover,
  alPuntero,
  alFpsAhora,
  alTerminarArrastre,
}: Props) {
  const capaFichas = useRef<Konva.Layer>(null);
  const nodos = useRef(new Map<string, Konva.Shape>());
  const medicion = useRef<Medicion>({
    activos: 0,
    maxSimultaneos: 0,
    medidor: null,
    redibujos: 0,
    inicio: 0,
    raf: 0,
    ultimoAviso: 0,
  });

  useImperativeHandle(
    ref,
    () => ({
      aplicarPosiciones: (p) => {
        for (const [id, nodo] of nodos.current) {
          const pos = p[id];
          if (pos) nodo.position(pos);
        }
        capaFichas.current?.batchDraw();
      },
    }),
    [],
  );

  // Cuenta los redibujos reales de la capa de fichas mientras hay un arrastre.
  useEffect(() => {
    const capa = capaFichas.current;
    if (!capa) return;
    const m = medicion.current;
    const alDibujar = () => {
      if (m.activos > 0) m.redibujos += 1;
    };
    capa.on("draw.medicion", alDibujar);
    return () => {
      capa.off("draw.medicion");
      cancelAnimationFrame(m.raf);
    };
  }, []);

  const empezarArrastre = useCallback(
    (nodo: Konva.Node) => {
      nodo.moveToTop();
      const m = medicion.current;
      m.activos += 1;
      m.maxSimultaneos = Math.max(m.maxSimultaneos, m.activos);
      if (m.activos > 1) return;
      m.medidor = new MedidorFps();
      m.redibujos = 0;
      m.maxSimultaneos = 1;
      m.inicio = performance.now();
      m.ultimoAviso = m.inicio;
      const bucle = (t: number) => {
        m.medidor?.fotograma(t);
        if (t - m.ultimoAviso >= 500) {
          m.ultimoAviso = t;
          const fps = m.medidor?.fpsActual ?? 0;
          alFpsAhora?.(fps > 0 ? fps : null);
        }
        m.raf = requestAnimationFrame(bucle);
      };
      m.raf = requestAnimationFrame(bucle);
    },
    [alFpsAhora],
  );

  const terminarArrastre = useCallback(() => {
    const m = medicion.current;
    m.activos = Math.max(0, m.activos - 1);
    if (m.activos > 0) return;
    cancelAnimationFrame(m.raf);
    const resumen = m.medidor?.resumen();
    const duracion = performance.now() - m.inicio;
    m.medidor = null;
    if (resumen && resumen.duracionMs >= 300) {
      alTerminarArrastre?.({
        ...resumen,
        redibujosPorSegundo: (m.redibujos * 1000) / duracion,
        simultaneosMax: m.maxSimultaneos,
      });
    } else {
      alFpsAhora?.(null);
    }
  }, [alTerminarArrastre, alFpsAhora]);

  const { escala } = camara;
  const jugadoresPrimero = [...fichas].sort(
    (a, b) => Number(a.tipo === "balon") - Number(b.tipo === "balon"),
  );

  return (
    <Stage width={ancho} height={alto} onPointerDown={(e) => alPuntero?.(tipoDePuntero(e.evt))}>
      <Layer listening={false} x={camara.x} y={camara.y} scaleX={escala} scaleY={escala}>
        <Shape
          perfectDrawEnabled={false}
          sceneFunc={(ctx) => pintarCampo(ctx._context, dims, escala, bordeM)}
        />
      </Layer>
      <Layer ref={capaFichas} x={camara.x} y={camara.y} scaleX={escala} scaleY={escala}>
        {jugadoresPrimero.map((f) => {
          const p = posiciones[f.id];
          if (!p) return null;
          const rTactil = radioTactil(f, escala);
          return (
            <Shape
              key={f.id}
              id={f.id}
              name="ficha"
              ref={(n) => {
                if (n) nodos.current.set(f.id, n);
                else nodos.current.delete(f.id);
              }}
              x={p.x}
              y={p.y}
              draggable={!bloqueada}
              perfectDrawEnabled={false}
              shadowForStrokeEnabled={false}
              sceneFunc={(ctx) => pintarFicha(ctx._context, f, escala)}
              hitFunc={(ctx, shape) => {
                ctx.beginPath();
                ctx.arc(0, 0, rTactil, 0, Math.PI * 2);
                ctx.closePath();
                ctx.fillStrokeShape(shape);
              }}
              onDragStart={(e) => empezarArrastre(e.target)}
              onDragMove={(e) => {
                const n = e.target;
                const lim = limitarAlCampo({ x: n.x(), y: n.y() }, dims, bordeM);
                if (lim.x !== n.x() || lim.y !== n.y()) n.position(lim);
              }}
              onDragEnd={(e) => {
                const n = e.target;
                alMover(f.id, { x: n.x(), y: n.y() });
                terminarArrastre();
              }}
            />
          );
        })}
      </Layer>
    </Stage>
  );
}
