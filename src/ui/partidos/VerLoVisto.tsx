"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Parte } from "@/core/partidos/partido";
import { formatoTiempo } from "@/core/geometry/anotaciones";
import { iniciosDeTrozos, trozoEn } from "@/core/partidos/trozos";
import type { FotogramaVisto } from "@/core/vision/interpretar";
import type { VideoParte } from "@/store/videosPartido";
import { Boton } from "../Boton";

/**
 * «Ver lo que ha visto la IA»: el vídeo de la parte con lo que la IA vio en cada imagen que
 * analizó encima (círculo amarillo = balón; recuadros = personas, con el color de camiseta que
 * leyó). Para que Darío juzgue con sus ojos si acierta.
 */

/** La imagen analizada más cercana a `t` (los fotogramas vienen ordenados por tiempo). */
export function fotogramaCercano(
  fotogramas: readonly FotogramaVisto[],
  t: number,
): FotogramaVisto | null {
  if (fotogramas.length === 0) return null;
  let a = 0;
  let b = fotogramas.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (fotogramas[m]!.t <= t) a = m;
    else b = m;
  }
  const fa = fotogramas[a]!;
  const fb = fotogramas[b]!;
  return Math.abs(fa.t - t) <= Math.abs(fb.t - t) ? fa : fb;
}

export function VerLoVisto({
  parte,
  fotogramas,
  video,
  alCerrar,
}: {
  parte: Parte;
  fotogramas: readonly FotogramaVisto[];
  video: VideoParte;
  alCerrar: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [indice, setIndice] = useState(0);
  const [t, setT] = useState(0);
  const [enMarcha, setEnMarcha] = useState(false);
  const [jugadores, setJugadores] = useState(true);
  const pendiente = useRef<number | null>(null);
  const duraciones = useMemo(() => video.trozos.map((x) => x.duracion), [video]);
  const inicios = useMemo(() => iniciosDeTrozos(duraciones), [duraciones]);
  const conBalon = useMemo(() => fotogramas.filter((f) => f.balon).length, [fotogramas]);
  const actual = fotogramaCercano(fotogramas, t);
  const cerca = actual && Math.abs(actual.t - t) <= 0.5 ? actual : null;

  /** Va al segundo `tp` de la parte (cambia de archivo si hace falta). */
  const irA = useCallback(
    (tp: number) => {
      const destino = Math.max(0, Math.min(video.duracion || Infinity, tp));
      const { indice: i, local } = trozoEn(duraciones, destino);
      const v = ref.current;
      if (i !== indice) {
        pendiente.current = local;
        setIndice(i);
      } else if (v) v.currentTime = local;
      setT((inicios[i] ?? 0) + local);
    },
    [duraciones, indice, inicios, video.duracion],
  );

  // Pinta lo visto encima del vídeo en cada fotograma de pantalla.
  useEffect(() => {
    let id = 0;
    const pintar = () => {
      id = requestAnimationFrame(pintar);
      const v = ref.current;
      const c = lienzo.current;
      if (!v || !c) return;
      const tp = (inicios[indice] ?? 0) + v.currentTime;
      setT((prev) => (Math.abs(prev - tp) > 0.02 ? tp : prev));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = v.clientWidth;
      const H = v.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr);
        c.height = Math.round(H * dpr);
      }
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!v.videoWidth || !v.videoHeight) return;
      // Rectángulo donde se ve la imagen (el vídeo se ajusta sin recortar).
      const esc = Math.min(W / v.videoWidth, H / v.videoHeight);
      const w = v.videoWidth * esc;
      const h = v.videoHeight * esc;
      const ox = (W - w) / 2;
      const oy = (H - h) / 2;
      const f = fotogramaCercano(fotogramas, tp);
      if (!f || Math.abs(f.t - tp) > 0.5) return;
      if (jugadores) {
        ctx.lineWidth = 1.5;
        for (const p of f.personas) {
          const col = p.color ? `rgb(${p.color[0]},${p.color[1]},${p.color[2]})` : "#ffffff";
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.85;
          ctx.strokeRect(
            ox + (p.x - p.ancho / 2) * w,
            oy + (p.y - p.alto / 2) * h,
            p.ancho * w,
            p.alto * h,
          );
        }
        ctx.globalAlpha = 1;
      }
      if (f.balon) {
        const x = ox + f.balon.x * w;
        const y = oy + f.balon.y * h;
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#000000";
        ctx.beginPath();
        ctx.arc(x, y, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#facc15";
        ctx.stroke();
      }
    };
    id = requestAnimationFrame(pintar);
    return () => cancelAnimationFrame(id);
  }, [fotogramas, indice, inicios, jugadores]);

  // Teclado: Espacio, ← →, Esc.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") alCerrar();
      else if (e.key === " ") {
        e.preventDefault();
        const v = ref.current;
        if (v) void (v.paused ? v.play() : v.pause());
      } else if (e.key === "ArrowRight") irA(t + (e.shiftKey ? 5 : 1 / 3));
      else if (e.key === "ArrowLeft") irA(t - (e.shiftKey ? 5 : 1 / 3));
      else return;
      e.stopPropagation();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [alCerrar, irA, t]);

  const saltar = (haciaDelante: boolean, soloConBalon: boolean) => {
    ref.current?.pause();
    const lista = soloConBalon ? fotogramas.filter((f) => f.balon) : fotogramas;
    const sig = haciaDelante
      ? lista.find((f) => f.t > t + 0.05)
      : [...lista].reverse().find((f) => f.t < t - 0.05);
    if (sig) irA(sig.t);
  };

  const pct = fotogramas.length ? Math.round((conBalon / fotogramas.length) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
      data-testid="ver-lo-visto"
      role="dialog"
      aria-label="Lo que ha visto la IA"
    >
      <div className="flex items-center gap-2 px-3 py-2 text-[13px]">
        <span className="min-w-0 flex-1 truncate">
          {parte}ª parte · la IA vio el balón en {conBalon} de {fotogramas.length} imágenes ({pct}{" "}
          %)
        </span>
        <Boton variante="fantasma" onClick={alCerrar} aria-label="Cerrar">
          ✕
        </Boton>
      </div>
      <div className="relative min-h-0 flex-1">
        <video
          ref={ref}
          src={video.trozos[indice]?.url}
          className="h-full w-full object-contain"
          playsInline
          muted
          onLoadedMetadata={() => {
            const v = ref.current;
            if (v && pendiente.current !== null) {
              v.currentTime = pendiente.current;
              pendiente.current = null;
            }
          }}
          onPlay={() => setEnMarcha(true)}
          onPause={() => setEnMarcha(false)}
          onEnded={() => {
            if (indice + 1 < video.trozos.length) {
              pendiente.current = 0;
              setIndice(indice + 1);
            }
          }}
          onClick={() => {
            const v = ref.current;
            if (v) void (v.paused ? v.play() : v.pause());
          }}
        />
        <canvas ref={lienzo} className="pointer-events-none absolute inset-0 h-full w-full" />
      </div>
      <div className="flex flex-col gap-2 px-3 py-2">
        <p className="text-[13px] text-white/80" data-testid="lo-visto-estado">
          {formatoTiempo(t)} ·{" "}
          {cerca
            ? cerca.balon
              ? "Balón visto (círculo amarillo)"
              : "En esta imagen no ha visto el balón"
            : "Aquí no hay imagen analizada"}
          {cerca && jugadores && ` · ${cerca.personas.length} personas`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Boton
            variante="principal"
            onClick={() => {
              const v = ref.current;
              if (v) void (v.paused ? v.play() : v.pause());
            }}
          >
            {enMarcha ? "Pausa" : "Reproducir"}
          </Boton>
          <Boton onClick={() => saltar(false, false)} aria-label="Imagen anterior de la IA">
            ‹ Imagen
          </Boton>
          <Boton onClick={() => saltar(true, false)} aria-label="Imagen siguiente de la IA">
            Imagen ›
          </Boton>
          <Boton onClick={() => saltar(true, true)}>Siguiente con balón</Boton>
          <Boton onClick={() => irA(t - 5)}>−5 s</Boton>
          <Boton onClick={() => irA(t + 5)}>+5 s</Boton>
          <Boton
            variante={jugadores ? "normal" : "fantasma"}
            onClick={() => setJugadores((j) => !j)}
          >
            {jugadores ? "Ocultar jugadores" : "Ver jugadores"}
          </Boton>
        </div>
      </div>
    </div>
  );
}
