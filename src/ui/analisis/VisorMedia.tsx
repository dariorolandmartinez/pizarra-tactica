"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  aNormalizado,
  aPixeles,
  crearAnotacion,
  encajar,
  esValida,
  factorAnotacion,
  formatoTiempo,
  tocaAnotacion,
  type Anotacion,
  type HerramientaAnotacion,
  type Rect,
} from "@/core/geometry/anotaciones";
import type { Vec2 } from "@/core/geometry/vec";
import {
  anotacionesEn,
  crearClip,
  fijarAnotaciones,
  nombrePorDefecto,
  paradaCruzada,
  paradasDelTramo,
  tramoValido,
  type Parada,
} from "@/core/clips/clip";
import { compartir, descargar, nombreArchivo, puedeCompartir } from "@/export/guardar";
import { actualizarClip, crearCarpeta, guardarClip } from "@/storage/clips";
import { guardarAjuste } from "@/storage/db";
import type { Ctx2D } from "@/render/pintores";
import { pintarDibujo, pintarFlecha, pintarZona } from "@/render/pintoresPizarra";
import { useMedia, type MediaAbierta } from "@/store/media";
import {
  IconoAdelante5,
  IconoAtras5,
  IconoBorrar,
  IconoCaptura,
  IconoCentrar,
  IconoCerrar,
  IconoDeshacer,
  IconoFlechaDiscontinua,
  IconoFlechas,
  IconoFormaCirculo,
  IconoFormaRect,
  IconoFotogramaAdelante,
  IconoFotogramaAtras,
  IconoGoma,
  IconoGuardar,
  IconoLapiz,
  IconoMarcaFin,
  IconoMarcaInicio,
  IconoPausa,
  IconoPlay,
} from "../iconos";
import { useTamano } from "../useTamano";
import { DialogoGuardarClip, type DestinoClip } from "./DialogoGuardarClip";

const COLORES = ["#facc15", "#ffffff", "#ef4444", "#3b82f6", "#22c55e"] as const;
const VELOCIDADES = [1, 0.5, 0.25] as const;
const FOTOGRAMA_S = 1 / 30;

type Herramienta = HerramientaAnotacion | "goma";

/** Dibuja una anotación en píxeles de pantalla (o de la captura). */
function pintarAnotacion(ctx: Ctx2D, a: Anotacion, r: Rect, factor: number): void {
  if (a.tipo === "lapiz") {
    pintarDibujo(
      ctx,
      { puntos: a.puntos.map((p) => aPixeles(r, p)), color: a.color, grosor: 1.2 },
      factor,
      1,
    );
    return;
  }
  const d = aPixeles(r, a.desde);
  const h = aPixeles(r, a.hasta);
  if (a.tipo === "flecha" || a.tipo === "flechaDiscontinua") {
    pintarFlecha(
      ctx,
      { tipo: a.tipo === "flecha" ? "pase" : "desmarque", desde: d, hasta: h, color: a.color },
      factor,
      1,
    );
    return;
  }
  ctx.save();
  ctx.translate((d.x + h.x) / 2, (d.y + h.y) / 2);
  pintarZona(
    ctx,
    {
      forma: a.tipo === "circulo" ? "elipse" : "rect",
      ancho: Math.abs(h.x - d.x),
      alto: Math.abs(h.y - d.y),
      color: a.color,
      discontinua: false,
      relleno: false,
    },
    factor,
    1,
  );
  ctx.restore();
}

function BotonVisor({
  etiqueta,
  activo = false,
  onClick,
  children,
  desactivado = false,
}: {
  etiqueta: string;
  activo?: boolean;
  onClick: () => void;
  children: ReactNode;
  desactivado?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      aria-pressed={activo || undefined}
      disabled={desactivado}
      onClick={onClick}
      className={`grid h-11 min-w-11 shrink-0 place-items-center rounded-xl px-2 text-white transition-colors disabled:opacity-35 ${
        activo ? "bg-white/20 ring-2 ring-amber-400" : "hover:bg-white/10 active:bg-white/20"
      }`}
    >
      {children}
    </button>
  );
}

/** Vídeo o imagen a pantalla completa para pausar, avanzar y dibujar encima mientras se explica. */
export function VisorMedia() {
  const media = useMedia((s) => s.media);
  if (!media) return null;
  return <Visor key={media.url} media={media} />;
}

function Visor({ media }: { media: MediaAbierta }) {
  const cerrar = useMedia((s) => s.cerrar);
  const raizRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const lienzoRef = useRef<HTMLCanvasElement>(null);
  const [refZona, { ancho, alto }] = useTamano<HTMLDivElement>();

  const [propio, setPropio] = useState({ ancho: 0, alto: 0 });
  const [herramienta, setHerramienta] = useState<Herramienta>("lapiz");
  const [color, setColor] = useState<string>(COLORES[0]);
  // Dibujos por momento del vídeo (en una imagen, todos en t = 0).
  const [paradas, setParadas] = useState<Parada[]>(() => [...(media.clip?.paradas ?? [])]);
  const [historial, setHistorial] = useState<Parada[][]>([]);
  const [cambiosClip, setCambiosClip] = useState(false);
  // Tramo para guardar un clip.
  const [inicio, setInicio] = useState<number | null>(null);
  const [fin, setFin] = useState<number | null>(null);
  const [dialogoClip, setDialogoClip] = useState(false);
  const [progreso, setProgreso] = useState<number | null>(null);
  const [enCurso, setEnCurso] = useState<Anotacion | null>(null);
  const puntero = useRef<number | null>(null);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [tiempo, setTiempo] = useState(0);
  const [duracion, setDuracion] = useState(0);
  const [velocidad, setVelocidad] = useState<number>(1);
  const [completa, setCompleta] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const rect = encajar(ancho, alto, propio.ancho, propio.alto);
  const factor = factorAnotacion(rect);
  const esVideo = media.tipo === "video";
  const anotaciones = anotacionesEn(paradas, esVideo ? tiempo : 0);
  const tramo = tramoValido(inicio, fin, duracion);

  /** Instante exacto del vídeo (para colgar ahí lo que se dibuja). */
  const ahora = () => (esVideo ? (videoRef.current?.currentTime ?? 0) : 0);

  const cambiar = (nuevas: readonly Anotacion[]) => {
    setHistorial((h) => [...h.slice(-99), paradas]);
    setParadas(fijarAnotaciones(paradas, ahora(), nuevas));
    setCambiosClip(true);
  };

  const deshacer = useCallback(() => {
    const previo = historial[historial.length - 1];
    if (!previo) return;
    setParadas(previo);
    setHistorial(historial.slice(0, -1));
    setCambiosClip(true);
  }, [historial]);

  // Pintar las anotaciones.
  useEffect(() => {
    const c = lienzoRef.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx || ancho === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(ancho * dpr);
    c.height = Math.round(alto * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, ancho, alto);
    for (const a of anotaciones) pintarAnotacion(ctx, a, rect, factor);
    if (enCurso) pintarAnotacion(ctx, enCurso, rect, factor);
  }, [anotaciones, enCurso, ancho, alto, rect, factor]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 2400);
    return () => clearTimeout(t);
  }, [aviso]);

  // Al reproducir, pararse solo donde hay dibujos.
  useEffect(() => {
    const v = videoRef.current;
    if (!reproduciendo || !v || paradas.length === 0) return;
    let previo = v.currentTime;
    let id = 0;
    const vigilar = () => {
      const t = v.currentTime;
      const p = paradaCruzada(paradas, previo, t);
      if (p) {
        v.pause();
        v.currentTime = p.t;
        setTiempo(p.t);
        return;
      }
      previo = t;
      id = requestAnimationFrame(vigilar);
    };
    id = requestAnimationFrame(vigilar);
    return () => cancelAnimationFrame(id);
  }, [reproduciendo, paradas]);

  // --- Vídeo ---------------------------------------------------------------------------------
  const video = () => videoRef.current;
  const irA = (t: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = t;
    setTiempo(t);
  };
  const marcarInicio = useCallback(() => {
    const t = videoRef.current?.currentTime ?? 0;
    setInicio(t);
    setFin((f) => (f !== null && f <= t ? null : f));
  }, []);
  const marcarFin = useCallback(() => {
    const t = videoRef.current?.currentTime ?? 0;
    setFin(t);
    setInicio((i) => (i !== null && i >= t ? null : i));
  }, []);
  const alternarReproduccion = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  }, []);
  const saltar = useCallback((s: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.min(Math.max(0, v.currentTime + s), v.duration || 0);
  }, []);
  const fotograma = useCallback((n: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = Math.min(Math.max(0, v.currentTime + n * FOTOGRAMA_S), v.duration || 0);
  }, []);

  // --- Dibujo ---------------------------------------------------------------------------------
  const local = (e: React.PointerEvent<HTMLCanvasElement>): Vec2 => {
    const b = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };

  const borrarEn = (p: Vec2) => {
    const tolerancia = Math.max(14, factor * 1.6);
    const restantes = anotaciones.filter((a) => !tocaAnotacion(a, rect, p, tolerancia));
    if (restantes.length !== anotaciones.length) cambiar(restantes);
  };

  const alPulsar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (puntero.current !== null || rect.ancho === 0) return;
    puntero.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const v = video();
    if (v && !v.paused) v.pause();
    const p = local(e);
    if (herramienta === "goma") {
      borrarEn(p);
      return;
    }
    setEnCurso(crearAnotacion(herramienta, aNormalizado(rect, p), color));
  };

  const alMover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (puntero.current !== e.pointerId) return;
    const p = local(e);
    if (herramienta === "goma") {
      borrarEn(p);
      return;
    }
    if (!enCurso) return;
    const n = aNormalizado(rect, p);
    if (enCurso.tipo === "lapiz") {
      const ultimo = aPixeles(rect, enCurso.puntos[enCurso.puntos.length - 1]!);
      if (Math.hypot(p.x - ultimo.x, p.y - ultimo.y) >= 3) {
        setEnCurso({ ...enCurso, puntos: [...enCurso.puntos, n] });
      }
    } else {
      setEnCurso({ ...enCurso, hasta: n });
    }
  };

  const alSoltar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (puntero.current !== e.pointerId) return;
    puntero.current = null;
    if (enCurso && esValida(enCurso, rect)) cambiar([...anotaciones, enCurso]);
    setEnCurso(null);
  };

  // --- Captura y pantalla completa ---------------------------------------------------------
  /** Lo que se ve ahora (fotograma y dibujos) como imagen. */
  const imagenActual = async (ladoMax: number, tipo: "image/png" | "image/jpeg") => {
    const fuente = media.tipo === "video" ? videoRef.current : imgRef.current;
    if (!fuente || propio.ancho === 0) return null;
    const escala = Math.min(1, ladoMax / Math.max(propio.ancho, propio.alto));
    const w = Math.round(propio.ancho * escala);
    const h = Math.round(propio.alto * escala);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(fuente, 0, 0, w, h);
    const r = { x: 0, y: 0, ancho: w, alto: h };
    for (const a of anotaciones) pintarAnotacion(ctx, a, r, factorAnotacion(r));
    return new Promise<Blob | null>((res) => c.toBlob(res, tipo, 0.85));
  };

  const capturar = async () => {
    const blob = await imagenActual(1920, "image/png");
    if (!blob) {
      setAviso("No se pudo hacer la captura");
      return;
    }
    const archivo = new File([blob], nombreArchivo(new Date(), "png", "captura"), {
      type: "image/png",
    });
    if (window.matchMedia("(pointer: coarse)").matches && puedeCompartir(archivo)) {
      try {
        await compartir(archivo);
        return;
      } catch {
        // Se descarga si no se puede compartir.
      }
    }
    descargar(archivo, archivo.name);
    setAviso("Captura guardada en Descargas");
  };

  // --- Clips -------------------------------------------------------------------------------
  const guardarClipNuevo = async (nombre: string, destino: DestinoClip) => {
    if (!tramo) return;
    setProgreso(0);
    try {
      const { recortarVideo } = await import("@/export/recortar");
      const blob = await recortarVideo(media.archivo, tramo.inicio, tramo.fin, (f) =>
        setProgreso(f),
      );
      const miniatura = await imagenActual(480, "image/jpeg");
      let carpetaId: string | null = null;
      let nombreCarpeta = "";
      if (destino && "id" in destino) carpetaId = destino.id;
      if (destino && "nueva" in destino) {
        const c = await crearCarpeta(destino.nueva);
        carpetaId = c.id;
        nombreCarpeta = c.nombre;
      }
      const clip = crearClip({
        nombre,
        carpetaId,
        duracion: tramo.fin - tramo.inicio,
        ancho: propio.ancho,
        alto: propio.alto,
        origen: { archivo: media.archivo.name, inicio: tramo.inicio, fin: tramo.fin },
        paradas: paradasDelTramo(paradas, tramo.inicio, tramo.fin),
      });
      await guardarClip(clip, blob, miniatura);
      void guardarAjuste("ultimaCarpetaClip", carpetaId);
      setDialogoClip(false);
      setAviso(nombreCarpeta ? `Clip guardado en «${nombreCarpeta}»` : "Clip guardado en Clips");
    } catch (e) {
      setAviso(e instanceof Error ? e.message : "No se pudo guardar el clip");
    } finally {
      setProgreso(null);
    }
  };

  const guardarDibujos = async () => {
    if (!media.clip) return;
    await actualizarClip(media.clip.id, { paradas });
    setCambiosClip(false);
    setAviso("Dibujos del clip guardados");
  };

  const salir = useCallback(() => {
    if (media.clip && cambiosClip && !window.confirm("¿Salir sin guardar los dibujos del clip?")) {
      return;
    }
    cerrar();
  }, [media.clip, cambiosClip, cerrar]);

  const alternarCompleta = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await raizRef.current?.requestFullscreen();
    } catch {
      setAviso("Este navegador no permite pantalla completa");
    }
  };

  useEffect(() => {
    const alCambiar = () => setCompleta(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", alCambiar);
    return () => {
      document.removeEventListener("fullscreenchange", alCambiar);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  // --- Teclado (portátil) -------------------------------------------------------------------
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        deshacer();
      } else if (e.key === " " && media.tipo === "video") {
        e.preventDefault();
        alternarReproduccion();
      } else if (e.key === "ArrowLeft" && media.tipo === "video") {
        e.preventDefault();
        if (e.shiftKey) saltar(-5);
        else fotograma(-1);
      } else if (e.key === "ArrowRight" && media.tipo === "video") {
        e.preventDefault();
        if (e.shiftKey) saltar(5);
        else fotograma(1);
      } else if (e.key.toLowerCase() === "i" && media.tipo === "video" && !media.clip) {
        marcarInicio();
      } else if (e.key.toLowerCase() === "o" && media.tipo === "video" && !media.clip) {
        marcarFin();
      } else if (e.key === "Escape" && !document.fullscreenElement) {
        salir();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [
    deshacer,
    alternarReproduccion,
    saltar,
    fotograma,
    salir,
    marcarInicio,
    marcarFin,
    media.tipo,
    media.clip,
  ]);

  const herramientas: ReadonlyArray<{ id: Herramienta; etiqueta: string; icono: ReactNode }> = [
    { id: "lapiz", etiqueta: "Lápiz", icono: <IconoLapiz /> },
    { id: "flecha", etiqueta: "Flecha", icono: <IconoFlechas /> },
    { id: "flechaDiscontinua", etiqueta: "Flecha discontinua", icono: <IconoFlechaDiscontinua /> },
    { id: "circulo", etiqueta: "Círculo", icono: <IconoFormaCirculo /> },
    { id: "rect", etiqueta: "Rectángulo", icono: <IconoFormaRect /> },
    { id: "goma", etiqueta: "Goma (toca un dibujo para borrarlo)", icono: <IconoGoma /> },
  ];

  return (
    <div
      ref={raizRef}
      role="dialog"
      aria-modal="true"
      aria-label={media.tipo === "video" ? "Vídeo" : "Imagen"}
      data-testid="visor-media"
      className="fixed inset-0 z-[60] flex touch-none flex-col bg-black text-white select-none"
    >
      <div
        className="flex flex-wrap items-center gap-1 bg-slate-950/95 px-2 py-1.5"
        style={{ paddingTop: "calc(6px + env(safe-area-inset-top))" }}
      >
        <BotonVisor etiqueta="Cerrar" onClick={salir}>
          <IconoCerrar />
        </BotonVisor>
        <div className="mx-1 h-8 w-px bg-white/15" />
        {herramientas.map((h) => (
          <BotonVisor
            key={h.id}
            etiqueta={h.etiqueta}
            activo={herramienta === h.id}
            onClick={() => setHerramienta(h.id)}
          >
            {h.icono}
          </BotonVisor>
        ))}
        <div className="mx-1 flex items-center gap-1.5">
          {COLORES.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              aria-pressed={color === c}
              onClick={() => {
                setColor(c);
                if (herramienta === "goma") setHerramienta("lapiz");
              }}
              className={`h-8 w-8 shrink-0 rounded-full ring-2 ring-offset-2 ring-offset-slate-950 ${
                color === c ? "ring-amber-400" : "ring-white/25"
              }`}
              style={{ background: c }}
            />
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <BotonVisor etiqueta="Deshacer" onClick={deshacer} desactivado={historial.length === 0}>
            <IconoDeshacer />
          </BotonVisor>
          <BotonVisor
            etiqueta={esVideo ? "Borrar los dibujos de este momento" : "Borrar todos los dibujos"}
            onClick={() => anotaciones.length && cambiar([])}
            desactivado={anotaciones.length === 0}
          >
            <IconoBorrar />
          </BotonVisor>
          <BotonVisor etiqueta="Captura (imagen con los dibujos)" onClick={() => void capturar()}>
            <IconoCaptura />
          </BotonVisor>
          <BotonVisor
            etiqueta={completa ? "Salir de pantalla completa" : "Pantalla completa"}
            activo={completa}
            onClick={() => void alternarCompleta()}
          >
            <IconoCentrar />
          </BotonVisor>
        </div>
      </div>

      <div ref={refZona} className="relative min-h-0 flex-1">
        {media.tipo === "video" ? (
          <video
            ref={videoRef}
            src={media.url}
            playsInline
            preload="auto"
            className="absolute inset-0 h-full w-full object-contain"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setPropio({ ancho: v.videoWidth, alto: v.videoHeight });
              setDuracion(v.duration);
            }}
            onTimeUpdate={(e) => setTiempo(e.currentTarget.currentTime)}
            onSeeked={(e) => setTiempo(e.currentTarget.currentTime)}
            onPlay={() => setReproduciendo(true)}
            onPause={(e) => {
              setReproduciendo(false);
              setTiempo(e.currentTarget.currentTime);
            }}
            onEnded={() => setReproduciendo(false)}
            onError={() => setAviso("Este vídeo no se puede reproducir en este navegador")}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgRef}
            src={media.url}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full object-contain"
            onLoad={(e) =>
              setPropio({
                ancho: e.currentTarget.naturalWidth,
                alto: e.currentTarget.naturalHeight,
              })
            }
            onError={() => setAviso("Esta imagen no se puede abrir en este navegador")}
          />
        )}
        <canvas
          ref={lienzoRef}
          data-testid="lienzo-anotaciones"
          className="absolute inset-0 h-full w-full touch-none"
          style={{ cursor: herramienta === "goma" ? "cell" : "crosshair" }}
          onPointerDown={alPulsar}
          onPointerMove={alMover}
          onPointerUp={alSoltar}
          onPointerCancel={alSoltar}
        />
        {dialogoClip && tramo && (
          <DialogoGuardarClip
            tramo={tramo}
            nombreInicial={nombrePorDefecto(tramo.inicio)}
            progreso={progreso}
            alCancelar={() => setDialogoClip(false)}
            alGuardar={(nombre, destino) => void guardarClipNuevo(nombre, destino)}
          />
        )}
        {aviso && (
          <div
            role="status"
            className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-emerald-500 px-4 py-2 text-[14px] font-semibold text-slate-950 shadow-lg"
          >
            {aviso}
          </div>
        )}
      </div>

      {media.tipo === "video" && (
        <div
          className="flex flex-wrap items-center gap-1 bg-slate-950/95 px-2 py-1.5"
          style={{ paddingBottom: "calc(6px + env(safe-area-inset-bottom))" }}
        >
          <BotonVisor etiqueta="Atrás 5 segundos" onClick={() => saltar(-5)}>
            <IconoAtras5 />
          </BotonVisor>
          <BotonVisor etiqueta="Fotograma anterior" onClick={() => fotograma(-1)}>
            <IconoFotogramaAtras />
          </BotonVisor>
          <button
            type="button"
            aria-label={reproduciendo ? "Pausa" : "Reproducir"}
            onClick={alternarReproduccion}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-amber-400 text-slate-950 active:bg-amber-300"
          >
            {reproduciendo ? <IconoPausa /> : <IconoPlay />}
          </button>
          <BotonVisor etiqueta="Fotograma siguiente" onClick={() => fotograma(1)}>
            <IconoFotogramaAdelante />
          </BotonVisor>
          <BotonVisor etiqueta="Adelante 5 segundos" onClick={() => saltar(5)}>
            <IconoAdelante5 />
          </BotonVisor>
          <div className="flex min-w-[180px] flex-1 items-center gap-2 px-1">
            <span className="w-11 text-right text-[13px] tabular-nums text-white/80">
              {formatoTiempo(tiempo)}
            </span>
            <div className="relative h-11 min-w-0 flex-1">
              {tramo && duracion > 0 && (
                <div
                  data-testid="tramo-clip"
                  className="pointer-events-none absolute top-1/2 z-[5] h-2.5 -translate-y-1/2 rounded-full bg-sky-300/55 ring-1 ring-sky-200/70"
                  style={{
                    left: `${(tramo.inicio / duracion) * 100}%`,
                    width: `${((tramo.fin - tramo.inicio) / duracion) * 100}%`,
                  }}
                />
              )}
              {duracion > 0 &&
                paradas.map((p) => (
                  <button
                    key={p.t}
                    type="button"
                    aria-label={`Ir al dibujo del ${formatoTiempo(p.t)}`}
                    title={`Dibujo en ${formatoTiempo(p.t)}`}
                    onClick={() => irA(p.t)}
                    className="absolute top-0 z-10 h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-amber-400 ring-2 ring-slate-950"
                    style={{ left: `${(p.t / duracion) * 100}%` }}
                  />
                ))}
              <input
                type="range"
                aria-label="Posición del vídeo"
                min={0}
                max={duracion || 0}
                step={0.01}
                value={Math.min(tiempo, duracion || 0)}
                onChange={(e) => {
                  const v = video();
                  if (v) v.currentTime = Number(e.target.value);
                  setTiempo(Number(e.target.value));
                }}
                className="relative h-11 w-full accent-amber-400"
              />
            </div>
            <span className="w-11 text-[13px] tabular-nums text-white/60">
              {formatoTiempo(duracion)}
            </span>
          </div>
          <button
            type="button"
            aria-label={`Velocidad ${velocidad}×`}
            onClick={() => {
              const i = VELOCIDADES.indexOf(velocidad as (typeof VELOCIDADES)[number]);
              const nueva = VELOCIDADES[(i + 1) % VELOCIDADES.length]!;
              setVelocidad(nueva);
              const v = video();
              if (v) v.playbackRate = nueva;
            }}
            className="h-11 min-w-14 shrink-0 rounded-xl px-2 text-[14px] font-semibold tabular-nums hover:bg-white/10 active:bg-white/20"
          >
            {String(velocidad).replace(".", ",")}×
          </button>
          <div className="flex w-full flex-wrap items-center gap-1.5 border-t border-white/10 pt-1.5">
            {media.clip ? (
              <>
                <span className="min-w-0 flex-1 truncate px-1 text-[14px] font-semibold">
                  {media.clip.nombre}
                </span>
                <button
                  type="button"
                  onClick={() => void guardarDibujos()}
                  disabled={!cambiosClip}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-[14px] font-semibold text-slate-950 active:bg-amber-300 disabled:opacity-40"
                >
                  <IconoGuardar />
                  Guardar dibujos
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={marcarInicio}
                  aria-label="Marcar inicio del clip"
                  title="Marcar inicio del clip (tecla I)"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-[14px] font-semibold hover:bg-white/15 active:bg-white/20"
                >
                  <IconoMarcaInicio />
                  Inicio{inicio !== null && ` ${formatoTiempo(inicio)}`}
                </button>
                <button
                  type="button"
                  onClick={marcarFin}
                  aria-label="Marcar fin del clip"
                  title="Marcar fin del clip (tecla O)"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-[14px] font-semibold hover:bg-white/15 active:bg-white/20"
                >
                  <IconoMarcaFin />
                  Fin{fin !== null && ` ${formatoTiempo(fin)}`}
                </button>
                <span className="order-last w-full px-1 text-[13px] text-white/55 sm:order-none sm:w-auto sm:min-w-0 sm:flex-1">
                  {tramo
                    ? `Clip de ${Math.round(tramo.fin - tramo.inicio)} s`
                    : "Marca inicio y fin para guardar un clip"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    videoRef.current?.pause();
                    setDialogoClip(true);
                  }}
                  disabled={!tramo}
                  className="ml-auto inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-amber-400 px-3 text-[14px] font-semibold text-slate-950 active:bg-amber-300 disabled:opacity-40"
                >
                  <IconoGuardar />
                  Guardar clip
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
