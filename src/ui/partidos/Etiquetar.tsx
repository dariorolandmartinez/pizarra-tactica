"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { enCampoEn } from "@/core/partidos/minutos";
import { describirEvento } from "@/core/partidos/estadisticas";
import {
  BOTONERA_NOSOTROS,
  BOTONERA_POSESION,
  BOTONERA_RIVAL,
  EVENTOS,
  alternarCrono,
  crearEvento,
  minuto,
  tiempoCrono,
  type Cronometro,
  type Evento,
  type Parte,
  type Partido,
  type TipoEvento,
} from "@/core/partidos/partido";
import { tipoDeArchivo } from "@/store/media";
import { useVideosPartido, type VideoParte } from "@/store/videosPartido";
import { iniciosDeTrozos, trozoEn } from "@/core/partidos/trozos";
import { Boton } from "../Boton";
import { IconoAdelante5, IconoAtras5, IconoPausa, IconoPlay } from "../iconos";
import { relojMs } from "../reloj";
import { Segmentos } from "./comun";

export type Fuente = "video" | "directo";
const VELOCIDADES = [1, 1.5, 2, 0.5] as const;

function BotonJugada({
  tipo,
  lado,
  onClick,
}: {
  tipo: TipoEvento;
  lado: "nosotros" | "rival" | "posesion";
  onClick: () => void;
}) {
  const def = EVENTOS[tipo];
  const color =
    lado === "nosotros"
      ? "bg-sky-500/20 ring-sky-400/40 hover:bg-sky-500/30 active:bg-sky-500/45"
      : lado === "rival"
        ? "bg-red-500/20 ring-red-400/40 hover:bg-red-500/30 active:bg-red-500/45"
        : "bg-white/8 ring-white/20 hover:bg-white/14 active:bg-white/25";
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-14 items-center justify-between gap-2 rounded-2xl px-3 text-left text-[15px] font-semibold ring-1 transition-colors ${color}`}
    >
      <span>{def.nombre}</span>
      <kbd className="hidden rounded-md bg-black/30 px-1.5 py-0.5 text-[11px] font-semibold text-white/60 md:inline">
        {def.tecla}
      </kbd>
    </button>
  );
}

/** En la columna «Rival» sobra decir «rival» en cada botón. */
const NOMBRE_SOBRE_VIDEO: Partial<Record<TipoEvento, string>> = {
  golRival: "Gol",
  parada: "Tiro a puerta (parada)",
  tiroRivalFuera: "Tiro fuera",
  cornerRival: "Córner",
  balonLargoRival: "Balón largo",
};

/** Botón pequeño de la botonera que va encima del vídeo. */
function BotonSobreVideo({
  tipo,
  lado,
  onClick,
}: {
  tipo: TipoEvento;
  lado: "nosotros" | "rival";
  onClick: () => void;
}) {
  const def = EVENTOS[tipo];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Marcar ${def.nombre}${lado === "rival" ? " (rival)" : ""}`}
      className={`min-h-9 shrink-0 rounded-lg px-2 text-left text-[13px] leading-tight font-semibold text-white ring-1 backdrop-blur-sm transition-colors ${
        lado === "nosotros"
          ? "bg-sky-900/70 ring-sky-300/40 hover:bg-sky-700/80 active:bg-sky-600"
          : "bg-red-950/70 ring-red-300/40 hover:bg-red-800/80 active:bg-red-700"
      }`}
    >
      {NOMBRE_SOBRE_VIDEO[tipo] ?? def.nombre}
    </button>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-[12px] font-semibold tracking-wide text-white/50 uppercase">{titulo}</h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">{children}</div>
    </section>
  );
}

/** Etiquetar jugadas con la botonera, viendo el vídeo de la parte o con el cronómetro. */
export function Etiquetar({
  partido,
  eventos,
  parte,
  alCambiarParte,
  fuente,
  alCambiarFuente,
  crono,
  alCambiarCrono,
  alAnadir,
  alCambiar,
  alBorrar,
  alDuracion,
}: {
  partido: Partido;
  eventos: readonly Evento[];
  parte: Parte;
  alCambiarParte: (p: Parte) => void;
  fuente: Fuente;
  alCambiarFuente: (f: Fuente) => void;
  crono: Cronometro;
  alCambiarCrono: (c: Cronometro) => void;
  alAnadir: (e: Evento) => void;
  alCambiar: (e: Evento) => void;
  alBorrar: (id: string) => void;
  alDuracion: (parte: Parte, segundos: number) => void;
}) {
  const idEntrada = useId();
  const videoRef = useRef<HTMLVideoElement>(null);
  const video = useVideosPartido((s) => (s.partidoId === partido.id ? s.videos[parte] : undefined));
  const fijarVideo = useVideosPartido((s) => s.fijar);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [tiempo, setTiempo] = useState(0);
  const [duracion, setDuracion] = useState(0);
  // La parte puede venir en varios vídeos seguidos: se ve uno cada vez y el tiempo de las
  // jugadas es el de la parte entera (lo que va antes de este vídeo + su tiempo).
  const [eleccion, setEleccion] = useState<{ v: VideoParte | undefined; i: number }>({
    v: undefined,
    i: 0,
  });
  const indice = eleccion.v === video ? eleccion.i : 0;
  const trozos = video?.trozos ?? [];
  const trozo = trozos[indice];
  const duraciones = trozos.map((t) => t.duracion);
  const desde = iniciosDeTrozos(duraciones)[indice] ?? 0;
  const total = (video?.duracion || 0) > 0 ? video!.duracion : duracion;
  /** Al cambiar de vídeo, adónde ir cuando cargue. */
  const pendiente = useRef<{ t: number; reproducir: boolean } | null>(null);
  // Botonera encima del vídeo (se recuerda si se dejó abierta) y pantalla completa con ella.
  const marcoRef = useRef<HTMLDivElement>(null);
  const [botoneraVideo, setBotoneraVideo] = useState(
    () => typeof localStorage !== "undefined" && localStorage.getItem("botonera-video") === "1",
  );
  const [completa, setCompleta] = useState(false);
  useEffect(() => {
    const cambio = () => setCompleta(document.fullscreenElement === marcoRef.current);
    document.addEventListener("fullscreenchange", cambio);
    return () => document.removeEventListener("fullscreenchange", cambio);
  }, []);
  const alternarBotoneraVideo = () => {
    setBotoneraVideo((v) => {
      localStorage.setItem("botonera-video", v ? "0" : "1");
      return !v;
    });
  };
  const alternarCompleta = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void marcoRef.current?.requestFullscreen().catch(() => undefined);
  };
  const [velocidad, setVelocidad] = useState<number>(1);
  const [reloj, setReloj] = useState(relojMs);
  const [aviso, setAviso] = useState<string | null>(null);

  // El cronómetro se repinta mientras corre.
  useEffect(() => {
    if (crono.desde === null) return;
    const id = setInterval(() => setReloj(relojMs()), 250);
    return () => clearInterval(id);
  }, [crono.desde]);

  const ahora = (): number =>
    fuente === "video"
      ? desde + (videoRef.current?.currentTime ?? 0)
      : tiempoCrono(crono, relojMs());

  /** Ir al segundo `t` de la parte (cambia de vídeo si hace falta). */
  const irA = (t: number, reproducir?: boolean) => {
    const v = videoRef.current;
    if (!v || !video) return;
    const destino = Math.min(Math.max(0, t), total || Infinity);
    const r = trozoEn(duraciones, destino);
    if (r.indice === indice) {
      v.currentTime = r.local;
      return;
    }
    pendiente.current = { t: r.local, reproducir: reproducir ?? !v.paused };
    setEleccion({ v: video, i: r.indice });
  };

  const deLaParte = eventos.filter((e) => e.parte === parte);
  const ultima = deLaParte.reduce<Evento | null>((u, e) => (!u || e.t >= u.t ? e : u), null);
  const [ultimaId, setUltimaId] = useState<string | null>(null);
  const enEdicion = eventos.find((e) => e.id === ultimaId) ?? ultima;

  const registrar = (tipo: TipoEvento) => {
    const e = crearEvento(partido.id, parte, ahora(), tipo);
    alAnadir(e);
    setUltimaId(e.id);
    setAviso(`${EVENTOS[tipo].nombre} · ${minuto(e.t)}`);
  };

  const alternar = () => {
    if (fuente === "video") {
      const v = videoRef.current;
      if (!v) return;
      if (v.paused) void v.play().catch(() => undefined);
      else v.pause();
    } else {
      const nuevo = alternarCrono(crono, relojMs());
      alCambiarCrono(nuevo);
      if (nuevo.desde === null) {
        const actual = partido.duracionParte[parte - 1] ?? 0;
        if (nuevo.acumulado > actual) alDuracion(parte, nuevo.acumulado);
      }
    }
  };

  const saltar = (s: number) => irA(ahora() + s);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 1500);
    return () => clearTimeout(t);
  }, [aviso]);

  // Teclas rápidas en el ordenador.
  const registrarRef = useRef(registrar);
  const alternarRef = useRef(alternar);
  const borrarUltimaRef = useRef(() => {});
  useEffect(() => {
    registrarRef.current = registrar;
    alternarRef.current = alternar;
    borrarUltimaRef.current = () => {
      if (enEdicion) alBorrar(enEdicion.id);
    };
  });
  useEffect(() => {
    const porTecla = new Map(
      Object.values(EVENTOS).map((d) => [d.tecla.toLowerCase(), d.tipo] as const),
    );
    const tecla = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      if (document.querySelector('[data-testid="visor-media"], [role="dialog"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        borrarUltimaRef.current();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " ") {
        e.preventDefault();
        alternarRef.current();
        return;
      }
      const tipo = porTecla.get(e.key.toLowerCase());
      if (tipo) {
        e.preventDefault();
        registrarRef.current(tipo);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  const convocatoria = [...partido.convocatoria].sort(
    (a, b) => Number(b.titular) - Number(a.titular) || a.dorsal - b.dorsal,
  );
  const def = enEdicion ? EVENTOS[enEdicion.tipo] : null;
  const marcha = fuente === "video" ? reproduciendo : crono.desde !== null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Segmentos
          etiqueta="Parte"
          valor={parte}
          alCambiar={alCambiarParte}
          opciones={[
            { valor: 1, texto: "1ª parte" },
            { valor: 2, texto: "2ª parte" },
          ]}
        />
        <Segmentos
          etiqueta="Cómo etiquetas"
          valor={fuente}
          alCambiar={alCambiarFuente}
          opciones={[
            { valor: "video", texto: "Con vídeo" },
            { valor: "directo", texto: "En directo" },
          ]}
        />
      </div>

      {fuente === "video" ? (
        <div className="flex flex-col gap-2">
          <input
            id={idEntrada}
            type="file"
            accept="video/*"
            multiple
            className="hidden"
            aria-label={`Vídeos de la ${parte}ª parte`}
            onChange={(e) => {
              const fs = [...(e.target.files ?? [])].filter((f) => tipoDeArchivo(f) === "video");
              e.target.value = "";
              if (fs.length) void fijarVideo(partido.id, parte, fs);
            }}
          />
          {video && trozo ? (
            <>
              <div
                ref={marcoRef}
                className={`relative overflow-hidden bg-black ${
                  completa ? "flex h-full w-full items-center" : "rounded-2xl"
                }`}
              >
                <video
                  ref={videoRef}
                  src={trozo.url}
                  playsInline
                  preload="auto"
                  onClick={alternar}
                  className={
                    completa
                      ? "h-full w-full object-contain"
                      : "max-h-[46dvh] w-full object-contain"
                  }
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    setDuracion(v.duration);
                    v.playbackRate = velocidad;
                    const parteEntera = video.duracion > 0 ? video.duracion : v.duration;
                    if (partido.duracionParte[parte - 1] !== parteEntera) {
                      alDuracion(parte, parteEntera);
                    }
                    const p = pendiente.current;
                    pendiente.current = null;
                    if (p) {
                      v.currentTime = p.t;
                      if (p.reproducir) void v.play().catch(() => undefined);
                    }
                  }}
                  onEnded={() => {
                    // Al acabar un vídeo sigue con el siguiente de la parte.
                    if (indice < trozos.length - 1) {
                      pendiente.current = { t: 0, reproducir: true };
                      setEleccion({ v: video, i: indice + 1 });
                    }
                  }}
                  onTimeUpdate={(e) => setTiempo(desde + e.currentTarget.currentTime)}
                  onSeeked={(e) => setTiempo(desde + e.currentTarget.currentTime)}
                  onPlay={() => setReproduciendo(true)}
                  onPause={() => setReproduciendo(false)}
                />
                {aviso && (
                  <span className="pointer-events-none absolute top-2 left-1/2 z-10 -translate-x-1/2 rounded-full bg-slate-800/95 text-white ring-1 ring-white/15 backdrop-blur px-3 py-1 text-[13px] font-semibold">
                    {aviso}
                  </span>
                )}
                <div className="absolute top-2 right-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={alternarBotoneraVideo}
                    aria-expanded={botoneraVideo}
                    className="min-h-9 rounded-lg bg-black/65 px-2.5 text-[13px] font-semibold text-white ring-1 ring-white/25 backdrop-blur-sm hover:bg-black/80"
                  >
                    {botoneraVideo ? "Ocultar botones" : "Marcar sobre el vídeo"}
                  </button>
                  <button
                    type="button"
                    onClick={alternarCompleta}
                    aria-label={completa ? "Salir de pantalla completa" : "Pantalla completa"}
                    className="grid h-9 w-9 place-items-center rounded-lg bg-black/65 text-white ring-1 ring-white/25 backdrop-blur-sm hover:bg-black/80"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="18"
                      height="18"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      {completa ? (
                        <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                      ) : (
                        <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
                      )}
                    </svg>
                  </button>
                </div>
                {botoneraVideo && (
                  <>
                    <div
                      className="absolute top-2 bottom-2 left-2 flex w-[30%] max-w-44 flex-col gap-1 overflow-y-auto"
                      data-testid="botonera-video-nosotros"
                    >
                      <span className="text-[11px] font-bold tracking-wide text-sky-200 uppercase drop-shadow">
                        Mi equipo
                      </span>
                      {BOTONERA_NOSOTROS.map((t) => (
                        <BotonSobreVideo
                          key={t}
                          tipo={t}
                          lado="nosotros"
                          onClick={() => registrar(t)}
                        />
                      ))}
                    </div>
                    <div
                      className="absolute top-12 right-2 bottom-2 flex w-[30%] max-w-44 flex-col gap-1 overflow-y-auto"
                      data-testid="botonera-video-rival"
                    >
                      <span className="truncate text-[11px] font-bold tracking-wide text-red-200 uppercase drop-shadow">
                        Rival · {partido.rival}
                      </span>
                      {BOTONERA_RIVAL.map((t) => (
                        <BotonSobreVideo
                          key={t}
                          tipo={t}
                          lado="rival"
                          onClick={() => registrar(t)}
                        />
                      ))}
                    </div>
                  </>
                )}
                {completa && (
                  <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl bg-black/70 px-2 py-1 ring-1 ring-white/20 backdrop-blur-sm">
                    <button
                      type="button"
                      aria-label="Atrás 5 segundos"
                      onClick={() => saltar(-5)}
                      className="grid h-10 w-10 place-items-center rounded-lg text-white hover:bg-white/10"
                    >
                      <IconoAtras5 />
                    </button>
                    <button
                      type="button"
                      aria-label={reproduciendo ? "Pausa" : "Reproducir"}
                      onClick={alternar}
                      className="grid h-10 w-10 place-items-center rounded-full bg-amber-400 text-white"
                    >
                      {reproduciendo ? <IconoPausa /> : <IconoPlay />}
                    </button>
                    <button
                      type="button"
                      aria-label="Adelante 5 segundos"
                      onClick={() => saltar(5)}
                      className="grid h-10 w-10 place-items-center rounded-lg text-white hover:bg-white/10"
                    >
                      <IconoAdelante5 />
                    </button>
                    <span className="px-1 text-[13px] text-white/85 tabular-nums">
                      {minuto(tiempo)} / {minuto(total)}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  aria-label="Atrás 5 segundos"
                  onClick={() => saltar(-5)}
                  className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white/10"
                >
                  <IconoAtras5 />
                </button>
                <button
                  type="button"
                  aria-label={reproduciendo ? "Pausa" : "Reproducir"}
                  onClick={alternar}
                  className="grid h-11 w-11 place-items-center rounded-full bg-amber-400 text-white"
                >
                  {reproduciendo ? <IconoPausa /> : <IconoPlay />}
                </button>
                <button
                  type="button"
                  aria-label="Adelante 5 segundos"
                  onClick={() => saltar(5)}
                  className="grid h-11 w-11 place-items-center rounded-xl hover:bg-white/10"
                >
                  <IconoAdelante5 />
                </button>
                <span className="w-12 text-right text-[13px] tabular-nums text-white/80">
                  {minuto(tiempo)}
                </span>
                <input
                  type="range"
                  aria-label="Posición del vídeo"
                  min={0}
                  max={total || 0}
                  step={0.1}
                  value={Math.min(tiempo, total || 0)}
                  onChange={(e) => irA(Number(e.target.value))}
                  className="h-11 min-w-[120px] flex-1 accent-amber-400"
                />
                <span className="w-12 text-[13px] tabular-nums text-white/55">{minuto(total)}</span>
                <button
                  type="button"
                  aria-label={`Velocidad ${velocidad}×`}
                  onClick={() => {
                    const i = VELOCIDADES.indexOf(velocidad as (typeof VELOCIDADES)[number]);
                    const n = VELOCIDADES[(i + 1) % VELOCIDADES.length]!;
                    setVelocidad(n);
                    if (videoRef.current) videoRef.current.playbackRate = n;
                  }}
                  className="h-11 min-w-14 rounded-xl px-2 text-[14px] font-semibold tabular-nums hover:bg-white/10"
                >
                  {String(velocidad).replace(".", ",")}×
                </button>
                <label
                  htmlFor={idEntrada}
                  className="ml-auto cursor-pointer rounded-xl px-3 py-2 text-[13px] text-white/60 hover:bg-white/10"
                >
                  {trozos.length > 1 ? "Cambiar vídeos" : "Cambiar vídeo"}
                </label>
              </div>
              {trozos.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="trozos-parte">
                  <span className="text-[13px] text-white/55">
                    La {parte}ª parte está en {trozos.length} vídeos:
                  </span>
                  {trozos.map((t, i) => (
                    <button
                      key={t.url}
                      type="button"
                      onClick={() => irA(iniciosDeTrozos(duraciones)[i] ?? 0, false)}
                      aria-pressed={i === indice}
                      title={t.archivo.name}
                      className={`min-h-9 rounded-lg px-2.5 text-[13px] font-semibold ${
                        i === indice ? "bg-white/15 text-white" : "text-white/60 hover:bg-white/10"
                      }`}
                    >
                      {i + 1}.{" "}
                      {t.archivo.name.length > 22
                        ? `${t.archivo.name.slice(0, 20)}…`
                        : t.archivo.name}{" "}
                      <span className="tabular-nums opacity-70">{minuto(t.duracion)}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-white/5 p-6 text-center">
              <p className="text-[15px] text-white/70">
                Elige el vídeo de la {parte}ª parte (de la galería o de los archivos). Si la cámara
                la cortó en varios archivos, elígelos todos a la vez: se ponen seguidos por su
                nombre. No se copian: la app los usa mientras etiquetas.
              </p>
              <label
                htmlFor={idEntrada}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-amber-400 px-4 text-[15px] font-semibold text-white"
              >
                Elegir vídeo de la {parte}ª parte
              </label>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/5 p-4">
          <span className="text-[44px] leading-none font-bold tabular-nums" data-testid="crono">
            {minuto(tiempoCrono(crono, Math.max(reloj, crono.desde ?? 0)))}
          </span>
          <Boton variante="principal" onClick={alternar}>
            {crono.desde === null ? (crono.acumulado > 0 ? "Seguir" : "Empezar la parte") : "Pausa"}
          </Boton>
          {crono.desde === null && crono.acumulado > 0 && (
            <Boton
              variante="fantasma"
              onClick={() => alCambiarCrono({ acumulado: 0, desde: null })}
            >
              Poner a cero
            </Boton>
          )}
          {aviso && (
            <span className="rounded-full bg-slate-800/95 text-white ring-1 ring-white/15 backdrop-blur px-3 py-1 text-[13px] font-semibold">
              {aviso}
            </span>
          )}
          <p className="w-full text-[13px] text-white/50">
            Pulsa «Empezar la parte» con el saque inicial y etiqueta desde el banquillo. Luego
            podrás ver las jugadas en el vídeo eligiéndolo en «Con vídeo».
          </p>
        </div>
      )}

      {!marcha && fuente === "video" && video && (
        <p className="-mt-2 text-[12px] text-white/45">
          Consejo: reproduce a 2× y pulsa un botón (o su tecla) en cuanto pase la jugada.
        </p>
      )}

      <Grupo titulo={`Nosotros`}>
        {BOTONERA_NOSOTROS.map((t) => (
          <BotonJugada key={t} tipo={t} lado="nosotros" onClick={() => registrar(t)} />
        ))}
      </Grupo>
      <Grupo titulo={`Rival · ${partido.rival}`}>
        {BOTONERA_RIVAL.map((t) => (
          <BotonJugada key={t} tipo={t} lado="rival" onClick={() => registrar(t)} />
        ))}
      </Grupo>
      <Grupo titulo="Posesión (opcional, para estimarla mejor)">
        {BOTONERA_POSESION.map((t) => (
          <BotonJugada key={t} tipo={t} lado="posesion" onClick={() => registrar(t)} />
        ))}
      </Grupo>

      {enEdicion && def && (
        <section
          className="sticky bottom-2 z-10 flex flex-col gap-2 rounded-2xl bg-slate-900/95 p-3 shadow-2xl ring-1 ring-white/15 backdrop-blur"
          data-testid="ultima-jugada"
        >
          <div className="flex items-center gap-2">
            <h3 className="min-w-0 flex-1 text-[15px] font-semibold">
              Última: {describirEvento(enEdicion)}
            </h3>
            <Boton
              variante="fantasma"
              className="text-red-200"
              onClick={() => alBorrar(enEdicion.id)}
            >
              Borrar
            </Boton>
          </div>
          {def.conZona && (
            <Segmentos
              etiqueta="Zona"
              valor={enEdicion.zona ?? "sin"}
              alCambiar={(z) => {
                const { zona: _z, ...resto } = enEdicion;
                void _z;
                alCambiar(z === "sin" ? resto : { ...resto, zona: z });
              }}
              opciones={[
                { valor: "propio", texto: "Campo propio" },
                { valor: "rival", texto: "Campo rival" },
                { valor: "sin", texto: "Sin zona" },
              ]}
            />
          )}
          {enEdicion.tipo === "cambio" && convocatoria.length > 0 && (
            <SaleEntra
              evento={enEdicion}
              convocatoria={convocatoria}
              enCampo={enCampoEn(partido, eventos, enEdicion.parte, enEdicion.t)}
              alCambiar={alCambiar}
            />
          )}
          {def.conDorsal && convocatoria.length > 0 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dorsal">
              {convocatoria.map((c) => (
                <button
                  key={c.dorsal}
                  type="button"
                  aria-pressed={enEdicion.dorsal === c.dorsal}
                  title={c.nombre || undefined}
                  onClick={() => {
                    const { dorsal: _d, ...resto } = enEdicion;
                    void _d;
                    alCambiar(
                      enEdicion.dorsal === c.dorsal ? resto : { ...resto, dorsal: c.dorsal },
                    );
                  }}
                  className={`h-11 min-w-11 rounded-xl px-2 text-[15px] font-semibold tabular-nums ${
                    enEdicion.dorsal === c.dorsal
                      ? "bg-amber-400 text-white"
                      : c.titular
                        ? "bg-white/12 hover:bg-white/20"
                        : "bg-white/5 text-white/70 hover:bg-white/15"
                  }`}
                >
                  {c.dorsal}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {deLaParte.length > 0 && (
        <section className="flex flex-col gap-1">
          <h3 className="text-[12px] font-semibold tracking-wide text-white/50 uppercase">
            Jugadas de la {parte}ª parte ({deLaParte.length})
          </h3>
          <ul className="flex flex-col gap-1">
            {[...deLaParte]
              .sort((a, b) => b.t - a.t)
              .slice(0, 8)
              .map((e) => (
                <li
                  key={e.id}
                  className="flex items-center gap-2 rounded-xl bg-white/4 px-3 py-1.5 text-[14px]"
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left"
                    onClick={() => setUltimaId(e.id)}
                  >
                    {describirEvento(e)}
                  </button>
                  <button
                    type="button"
                    aria-label={`Borrar ${describirEvento(e)}`}
                    onClick={() => alBorrar(e.id)}
                    className="grid h-9 w-9 place-items-center rounded-lg text-white/60 hover:bg-white/10"
                  >
                    ×
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** En un cambio: quién sale (de los que están en el campo) y quién entra (del banquillo). */
function SaleEntra({
  evento,
  convocatoria,
  enCampo,
  alCambiar,
}: {
  evento: Evento;
  convocatoria: readonly { dorsal: number; nombre: string }[];
  enCampo: ReadonlySet<number>;
  alCambiar: (e: Evento) => void;
}) {
  const fila = (titulo: "Sale" | "Entra", lista: readonly { dorsal: number; nombre: string }[]) => {
    const actual = titulo === "Sale" ? evento.dorsal : evento.entra;
    const poner = (d: number) => {
      const { dorsal, entra, ...resto } = evento;
      const sale = titulo === "Sale" ? (actual === d ? undefined : d) : dorsal;
      const ent = titulo === "Entra" ? (actual === d ? undefined : d) : entra;
      alCambiar({
        ...resto,
        ...(sale !== undefined ? { dorsal: sale } : {}),
        ...(ent !== undefined ? { entra: ent } : {}),
      });
    };
    return (
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={titulo}>
        <span className="w-12 text-[13px] text-white/60">{titulo}</span>
        {lista.map((c) => (
          <button
            key={c.dorsal}
            type="button"
            aria-pressed={actual === c.dorsal}
            title={c.nombre || undefined}
            onClick={() => poner(c.dorsal)}
            className={`h-11 min-w-11 rounded-xl px-2 text-[15px] font-semibold tabular-nums ${
              actual === c.dorsal ? "bg-amber-400 text-white" : "bg-white/10 hover:bg-white/20"
            }`}
          >
            {c.dorsal}
          </button>
        ))}
      </div>
    );
  };
  return (
    <div className="flex flex-col gap-1.5">
      {fila(
        "Sale",
        convocatoria.filter((c) => enCampo.has(c.dorsal)),
      )}
      {fila(
        "Entra",
        convocatoria.filter((c) => !enCampo.has(c.dorsal)),
      )}
    </div>
  );
}
