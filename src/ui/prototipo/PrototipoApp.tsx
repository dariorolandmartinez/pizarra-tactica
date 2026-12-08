"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { estadoEn, tiempoIdaYVuelta } from "@/core/engine/estadoEn";
import { CAMPO_F11, camaraAjustada } from "@/core/geometry/campo";
import type { Vec2 } from "@/core/geometry/vec";
import {
  crearFichasPrototipo,
  posicionesEjemploA,
  posicionesEjemploB,
} from "@/core/model/escenaPrototipo";
import { DURACION_PROTOTIPO_S, type AnimacionAB, type Posiciones } from "@/core/model/prototipo";
import { describirPantalla, obtenerInfoNavegador } from "@/diagnostico/capacidades";
import { probarH264 } from "@/export/configuracion";
import { hayMediaRecorder, tiposMediaRecorderAdmitidos } from "@/export/mediarecorder";
import { hayWebCodecs } from "@/export/capacidades";
import { instalarBloqueoGestos } from "@/input/bloqueoGestos";
import EscenaKonva, { type EscenaKonvaHandle } from "@/render/EscenaKonva";
import { COLORES } from "@/render/pintores";
import { crearPintorDeFotograma } from "@/render/pintorEscena";
import { reproducir } from "@/render/reproductor";
import { useDiagnostico } from "@/store/diagnostico";
import { useExportacion } from "@/store/exportacion";
import { useTamano } from "../useTamano";
import { BarraHerramientas, type OrigenPosicion } from "./BarraHerramientas";
import { DialogoExportacion } from "../DialogoExportacion";
import { IndicadorFps, PanelDiagnostico } from "./PanelDiagnostico";

const BORDE_M = 2.5;
const FPS_VIDEO = 30;
const DURACION_VIDEO_S = 10;
const HOLGURA_PX = 8;
const ANCHO_MIN_CAMPO_PX = 600;
const ANCHO_PANEL_PX = 400;

export default function PrototipoApp() {
  const fichas = useMemo(() => crearFichasPrototipo(), []);
  const [posiciones, setPosiciones] = useState<Posiciones>(posicionesEjemploA);
  const [posA, setPosA] = useState<Posiciones>(posicionesEjemploA);
  const [posB, setPosB] = useState<Posiciones>(posicionesEjemploB);
  const [origenA, setOrigenA] = useState<OrigenPosicion>("ejemplo");
  const [origenB, setOrigenB] = useState<OrigenPosicion>("ejemplo");
  const [reproduciendo, setReproduciendo] = useState(false);
  // Abierto de entrada solo si cabe junto al campo; en pantallas pequeñas se abre con el botón.
  const [panelAbierto, setPanelAbierto] = useState(
    () => window.innerWidth >= ANCHO_MIN_CAMPO_PX + ANCHO_PANEL_PX,
  );
  const [aviso, setAviso] = useState<string | null>(null);

  const exportando = useExportacion((s) => s.fase.tipo === "exportando");
  const registrarPuntero = useDiagnostico((s) => s.registrarPuntero);
  const fijarFpsAhora = useDiagnostico((s) => s.fijarFpsAhora);
  const registrarArrastre = useDiagnostico((s) => s.registrarArrastre);

  const escena = useRef<EscenaKonvaHandle>(null);
  const detener = useRef<(() => number) | null>(null);
  const [refContenedor, { ancho, alto }] = useTamano<HTMLDivElement>();
  const [refBarra, { alto: altoBarra }] = useTamano<HTMLDivElement>();
  const [refPanel, { ancho: anchoPanel }] = useTamano<HTMLDivElement>();
  // Con sitio suficiente, el campo se aparta del panel para que no tape fichas; si no, se superpone.
  const reservaPanel =
    panelAbierto && anchoPanel > 0 && ancho - anchoPanel >= ANCHO_MIN_CAMPO_PX
      ? anchoPanel + HOLGURA_PX
      : 0;

  // Se recalcula en cada render (cambia al girar la tablet o redimensionar la ventana).
  const pantalla = ancho > 0 ? describirPantalla() : "";

  const anim: AnimacionAB = useMemo(
    () => ({ a: posA, b: posB, duracion: DURACION_PROTOTIPO_S }),
    [posA, posB],
  );

  const camara = useMemo(
    () =>
      camaraAjustada(ancho, alto, CAMPO_F11, BORDE_M, {
        arriba: HOLGURA_PX,
        abajo: altoBarra + 2 * HOLGURA_PX,
        izquierda: HOLGURA_PX,
        derecha: HOLGURA_PX + reservaPanel,
      }),
    [ancho, alto, altoBarra, reservaPanel],
  );

  // Bloqueo de gestos de la página y detección de capacidades al arrancar.
  useEffect(() => {
    const quitar = instalarBloqueoGestos();
    let vivo = true;
    void (async () => {
      const navegador = await obtenerInfoNavegador();
      if (!vivo) return;
      const diag = useDiagnostico.getState();
      diag.fijarCapacidades({
        navegador,
        webcodecs: hayWebCodecs(),
        mediaRecorder: hayMediaRecorder(),
        tiposMediaRecorder: tiposMediaRecorderAdmitidos(),
      });
      const pruebas = await probarH264(FPS_VIDEO);
      if (vivo) useDiagnostico.getState().fijarPruebasH264(pruebas);
    })();
    return () => {
      vivo = false;
      quitar();
    };
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 1600);
    return () => clearTimeout(t);
  }, [aviso]);

  const alMover = useCallback((id: string, p: Vec2) => {
    setPosiciones((prev) => ({ ...prev, [id]: p }));
  }, []);

  const pararReproduccion = useCallback(() => {
    if (!detener.current) return;
    const t = detener.current();
    detener.current = null;
    setPosiciones(estadoEn(anim, t));
    setReproduciendo(false);
  }, [anim]);

  const alReproducir = () => {
    if (reproduciendo) {
      pararReproduccion();
      return;
    }
    setReproduciendo(true);
    detener.current = reproducir({
      duracion: anim.duracion,
      aplicar: (t) => escena.current?.aplicarPosiciones(estadoEn(anim, t)),
      alTerminar: () => {
        detener.current = null;
        setPosiciones(anim.b);
        setReproduciendo(false);
      },
    });
  };

  const alExportar = () => {
    pararReproduccion();
    const pintor = crearPintorDeFotograma({ dims: CAMPO_F11, fichas, bordeM: BORDE_M }, (t) =>
      estadoEn(anim, tiempoIdaYVuelta(t, anim.duracion)),
    );
    void useExportacion
      .getState()
      .exportar(pintor, { duracionS: DURACION_VIDEO_S, fps: FPS_VIDEO });
  };

  return (
    <div
      ref={refContenedor}
      className="fixed inset-0 overflow-hidden touch-none select-none"
      style={{ background: COLORES.exterior }}
      data-testid="prototipo"
    >
      {ancho > 0 && alto > 0 && (
        <EscenaKonva
          ref={escena}
          ancho={ancho}
          alto={alto}
          camara={camara}
          dims={CAMPO_F11}
          bordeM={BORDE_M}
          fichas={fichas}
          posiciones={posiciones}
          bloqueada={reproduciendo || exportando}
          alMover={alMover}
          alPuntero={registrarPuntero}
          alFpsAhora={fijarFpsAhora}
          alTerminarArrastre={registrarArrastre}
        />
      )}

      <div className="pointer-events-none absolute top-2 left-2">
        <IndicadorFps />
      </div>

      {panelAbierto && (
        <div
          ref={refPanel}
          className="pointer-events-none absolute top-2 right-2 flex"
          style={{ bottom: altoBarra + 2 * HOLGURA_PX }}
        >
          <PanelDiagnostico pantalla={pantalla} />
        </div>
      )}

      {aviso && (
        <div
          role="status"
          className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg"
        >
          {aviso}
        </div>
      )}

      <div
        ref={refBarra}
        className="pointer-events-none absolute inset-x-2 flex justify-center"
        style={{ bottom: `calc(${HOLGURA_PX}px + env(safe-area-inset-bottom))` }}
      >
        <BarraHerramientas
          origenA={origenA}
          origenB={origenB}
          reproduciendo={reproduciendo}
          exportando={exportando}
          panelAbierto={panelAbierto}
          alGuardarA={() => {
            setPosA(posiciones);
            setOrigenA("guardada");
            setAviso("Posición A guardada");
          }}
          alGuardarB={() => {
            setPosB(posiciones);
            setOrigenB("guardada");
            setAviso("Posición B guardada");
          }}
          alIrA={() => setPosiciones(posA)}
          alIrB={() => setPosiciones(posB)}
          alReproducir={alReproducir}
          alExportar={alExportar}
          alAlternarPanel={() => setPanelAbierto((v) => !v)}
        />
      </div>

      <DialogoExportacion />
    </div>
  );
}
