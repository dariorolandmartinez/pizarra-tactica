"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { textoDuracion, type Carpeta, type Clip } from "@/core/clips/clip";
import {
  actualizarClip,
  borrarCarpeta,
  borrarClip,
  borrarTodosLosClips,
  crearCarpeta,
  listarCarpetas,
  listarClips,
  miniaturasDeClips,
  renombrarCarpeta,
  videoDeClip,
} from "@/storage/clips";
import { useCambiosPartido } from "@/store/cambiosPartido";
import { useMedia } from "@/store/media";
import { SelectorMedia } from "../analisis/SelectorMedia";
import { Boton } from "../Boton";
import { haceCuanto } from "../fechas";
import { IconoCarpeta, IconoDescargar, IconoMas, IconoMedia } from "../iconos";
import { Modal } from "../Modal";
import { ClipsConIA } from "./ClipsConIA";
import { importarVideos } from "./importarVideos";
import { descargarClip } from "./descargarClip";

type Filtro = "todos" | "sin" | string;

type Dialogo =
  | { tipo: "nuevaCarpeta" }
  | { tipo: "renombrarCarpeta"; carpeta: Carpeta }
  | { tipo: "borrarCarpeta"; carpeta: Carpeta }
  | { tipo: "renombrarClip"; clip: Clip }
  | { tipo: "moverClip"; clip: Clip }
  | { tipo: "borrarClip"; clip: Clip }
  | { tipo: "borrarTodo" }
  | null;

function DialogoNombre({
  titulo,
  inicial,
  etiqueta,
  alCerrar,
  alAceptar,
}: {
  titulo: string;
  inicial: string;
  etiqueta: string;
  alCerrar: () => void;
  alAceptar: (nombre: string) => void;
}) {
  const [nombre, setNombre] = useState(inicial);
  return (
    <Modal titulo={titulo} alCerrar={alCerrar}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (nombre.trim()) alAceptar(nombre.trim());
        }}
      >
        <label className="flex flex-col gap-1.5 text-[14px] text-white/75">
          {etiqueta}
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            autoFocus
            className="min-h-11 rounded-xl bg-white/10 px-3 text-[16px] text-white focus:outline-2 focus:outline-amber-400"
          />
        </label>
        <div className="flex justify-end gap-2">
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="principal" disabled={!nombre.trim()}>
            Aceptar
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

function TarjetaClip({
  clip,
  carpeta,
  miniatura,
  alAbrir,
  alDescargar,
  alDescargarSinDibujos,
  alRenombrar,
  alMover,
  alBorrar,
}: {
  clip: Clip;
  carpeta: string | null;
  miniatura: string | undefined;
  alAbrir: () => void;
  alDescargar: () => void;
  alDescargarSinDibujos: () => void;
  alRenombrar: () => void;
  alMover: () => void;
  alBorrar: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const cerrarY = (f: () => void) => () => {
    setMenu(false);
    f();
  };
  return (
    <article
      className="relative flex flex-col overflow-hidden rounded-2xl bg-white/6 ring-1 ring-white/10"
      data-testid="tarjeta-clip"
    >
      <button
        type="button"
        onClick={alAbrir}
        className="group relative aspect-video w-full bg-black"
        aria-label={`Ver ${clip.nombre}`}
      >
        {miniatura && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={miniatura} alt="" className="h-full w-full object-cover" draggable={false} />
        )}
        <span className="absolute right-2 bottom-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[12px] font-semibold tabular-nums">
          {textoDuracion(clip.duracion)}
        </span>
        {clip.paradas.length > 0 && (
          <span className="absolute top-2 left-2 rounded-md bg-amber-400 px-1.5 py-0.5 text-[11px] font-semibold text-white">
            Con dibujos
          </span>
        )}
      </button>
      <div className="flex items-start gap-1 p-2.5">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold">{clip.nombre}</h3>
          <p className="truncate text-[12px] text-white/50">
            {carpeta ?? "Sin carpeta"} · {haceCuanto(clip.creado)}
          </p>
        </div>
        <button
          type="button"
          aria-label={`Descargar ${clip.nombre}`}
          title={clip.paradas.length > 0 ? "Descargar con los dibujos" : "Descargar"}
          onClick={alDescargar}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl hover:bg-white/10 active:bg-white/20"
        >
          <IconoDescargar />
        </button>
        <button
          type="button"
          aria-label={`Borrar ${clip.nombre}`}
          title="Borrar"
          onClick={alBorrar}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-red-200/80 hover:bg-white/10 active:bg-white/20"
        >
          <svg
            viewBox="0 0 24 24"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
          </svg>
        </button>
        <button
          type="button"
          aria-label={`Más opciones de ${clip.nombre}`}
          onClick={() => setMenu((v) => !v)}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl hover:bg-white/10 active:bg-white/20"
        >
          <IconoMas />
        </button>
      </div>
      {menu && (
        <>
          <div className="fixed inset-0 z-30" onPointerDown={() => setMenu(false)} />
          <div
            role="menu"
            className="absolute right-2 bottom-14 z-40 flex w-52 flex-col gap-1 rounded-2xl bg-slate-900 p-2 shadow-2xl ring-1 ring-white/10"
          >
            {(
              [
                ...(clip.paradas.length > 0
                  ? ([["Descargar sin dibujos", alDescargarSinDibujos]] as const)
                  : []),
                ["Renombrar", alRenombrar],
                ["Mover a carpeta", alMover],
                ["Borrar", alBorrar],
              ] as const
            ).map(([t, f]) => (
              <button
                key={t}
                role="menuitem"
                type="button"
                onClick={cerrarY(f)}
                className={`min-h-11 rounded-xl px-3 text-left text-[15px] hover:bg-white/10 ${
                  t === "Borrar" ? "text-red-200" : ""
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

/** «Clips y patrones»: carpetas y clips guardados en la app; abrir vídeo para recortar más. */
export function ModuloClips() {
  const media = useMedia((s) => s.media);
  const abrirClip = useMedia((s) => s.abrirClip);
  const version = useCambiosPartido((s) => s.version);
  const [carpetas, setCarpetas] = useState<Carpeta[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [miniaturas, setMiniaturas] = useState<Map<string, string>>(new Map());
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [preparando, setPreparando] = useState<{ nombre: string; progreso: number } | null>(null);

  const recargar = useCallback(async () => {
    const [cs, cl, mi] = await Promise.all([listarCarpetas(), listarClips(), miniaturasDeClips()]);
    setCarpetas(cs);
    setClips(cl);
    setMiniaturas((previas) => {
      previas.forEach((u) => URL.revokeObjectURL(u));
      return new Map([...mi].map(([id, b]) => [id, URL.createObjectURL(b)]));
    });
  }, []);

  // Al cerrar el visor o al crear clips con la IA, se vuelve a leer la lista.
  useEffect(() => {
    if (media) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recargar();
  }, [media, recargar, version]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 2600);
    return () => clearTimeout(t);
  }, [aviso]);

  const nombreCarpeta = useMemo(() => new Map(carpetas.map((c) => [c.id, c.nombre])), [carpetas]);
  const visibles = clips.filter((c) =>
    filtro === "todos" ? true : filtro === "sin" ? c.carpetaId === null : c.carpetaId === filtro,
  );
  const carpetaActual = carpetas.find((c) => c.id === filtro) ?? null;
  const cuenta = (f: Filtro) =>
    clips.filter((c) =>
      f === "todos" ? true : f === "sin" ? c.carpetaId === null : c.carpetaId === f,
    ).length;

  // Vídeos ya recortados (XbotGo, móvil…): a la carpeta que se está viendo, si hay una.
  const importar = async (archivos: File[]) => {
    const carpetaId = carpetaActual?.id ?? null;
    const n = await importarVideos(archivos, { carpetaId }, (h, t) =>
      setAviso(`Importando vídeos… ${h} de ${t}`),
    );
    setAviso(n === 1 ? "1 vídeo importado" : `${n} vídeos importados`);
    await recargar();
  };

  const abrir = async (clip: Clip) => {
    const video = await videoDeClip(clip.id);
    if (!video) {
      setError("No se encuentra el vídeo de este clip");
      return;
    }
    abrirClip(clip, video);
  };

  const bajar = async (clip: Clip, conDibujos: boolean) => {
    if (preparando) return;
    const conProgreso = conDibujos && clip.paradas.length > 0;
    if (conProgreso) setPreparando({ nombre: clip.nombre, progreso: 0 });
    try {
      const r = await descargarClip(clip, conDibujos, (f) =>
        setPreparando({ nombre: clip.nombre, progreso: f }),
      );
      if (r === "descargado") setAviso("Clip descargado");
      if (r === "sin-video") setError("No se encuentra el vídeo de este clip");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo crear el vídeo con los dibujos");
    } finally {
      setPreparando(null);
    }
  };

  const filtros: { id: Filtro; nombre: string }[] = [
    { id: "todos", nombre: "Todos" },
    ...carpetas.map((c) => ({ id: c.id, nombre: c.nombre })),
    { id: "sin", nombre: "Sin carpeta" },
  ];

  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid="modulo-clips"
    >
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-3 py-4 sm:px-5">
        <header className="flex flex-wrap items-center gap-2">
          <h1 className="mr-auto hidden text-[26px] leading-tight font-bold tracking-tight md:block">
            Clips y patrones
          </h1>
          <Boton onClick={() => setDialogo({ tipo: "nuevaCarpeta" })}>
            <IconoCarpeta />
            Nueva carpeta
          </Boton>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-white/8 px-3 text-[15px] font-semibold hover:bg-white/14">
            Importar vídeos
            <input
              type="file"
              accept="video/*"
              multiple
              className="hidden"
              aria-label="Importar vídeos como clips"
              onChange={(e) => {
                const fs = [...(e.target.files ?? [])];
                e.target.value = "";
                if (fs.length) void importar(fs);
              }}
            />
          </label>
          <SelectorMedia alError={setError}>
            {(abrirArchivo) => (
              <Boton variante="principal" onClick={abrirArchivo}>
                <IconoMedia />
                Abrir vídeo
              </Boton>
            )}
          </SelectorMedia>
        </header>

        <ClipsConIA />

        <p className="text-[14px] text-white/60">
          O a mano: abre el vídeo de un partido, marca <b className="text-white/85">Inicio</b> y{" "}
          <b className="text-white/85">Fin</b>, dibuja encima si quieres y pulsa{" "}
          <b className="text-white/85">Guardar clip</b>. Se guarda aquí, en la carpeta que elijas.
        </p>
        {error && <p className="text-[14px] text-red-200">{error}</p>}

        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Carpetas">
          {filtros.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filtro === f.id}
              onClick={() => setFiltro(f.id)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-[14px] font-semibold transition-colors ${
                filtro === f.id
                  ? "bg-amber-400 text-white"
                  : "bg-white/8 text-white/85 hover:bg-white/14"
              }`}
            >
              {f.id !== "todos" && f.id !== "sin" && <IconoCarpeta />}
              {f.nombre}
              <span className="opacity-60">{cuenta(f.id)}</span>
            </button>
          ))}
        </div>

        {carpetaActual && (
          <div className="flex flex-wrap gap-2">
            <Boton
              variante="fantasma"
              onClick={() => setDialogo({ tipo: "renombrarCarpeta", carpeta: carpetaActual })}
            >
              Renombrar carpeta
            </Boton>
            <Boton
              variante="fantasma"
              className="text-red-200"
              onClick={() => setDialogo({ tipo: "borrarCarpeta", carpeta: carpetaActual })}
            >
              Borrar carpeta
            </Boton>
          </div>
        )}

        {visibles.length === 0 ? (
          <div className="rounded-3xl bg-white/5 p-8 text-center text-[15px] text-white/60">
            {clips.length === 0
              ? "Aún no tienes clips. Pulsa «Abrir vídeo» para empezar."
              : "No hay clips en esta carpeta."}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibles.map((c) => (
              <TarjetaClip
                key={c.id}
                clip={c}
                carpeta={c.carpetaId ? (nombreCarpeta.get(c.carpetaId) ?? null) : null}
                miniatura={miniaturas.get(c.id)}
                alAbrir={() => void abrir(c)}
                alDescargar={() => void bajar(c, true)}
                alDescargarSinDibujos={() => void bajar(c, false)}
                alRenombrar={() => setDialogo({ tipo: "renombrarClip", clip: c })}
                alMover={() => setDialogo({ tipo: "moverClip", clip: c })}
                alBorrar={() => setDialogo({ tipo: "borrarClip", clip: c })}
              />
            ))}
          </div>
        )}
        {(clips.length > 0 || carpetas.length > 0) && (
          <div className="flex justify-center pt-2">
            <Boton
              variante="fantasma"
              className="text-red-200"
              onClick={() => setDialogo({ tipo: "borrarTodo" })}
            >
              Borrar todos los clips y carpetas
            </Boton>
          </div>
        )}
        <p className="pt-2 text-center text-[13px] text-white/40">
          Los clips se guardan en este dispositivo.
        </p>
      </div>

      {preparando && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-40 flex w-[min(360px,90vw)] -translate-x-1/2 flex-col gap-1.5 rounded-2xl bg-slate-900 px-4 py-3 shadow-2xl ring-1 ring-white/10"
        >
          <span className="text-[14px] font-semibold">
            Creando vídeo con dibujos… {Math.round(preparando.progreso * 100)} %
          </span>
          <div className="h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-amber-400"
              style={{ width: `${Math.round(preparando.progreso * 100)}%` }}
            />
          </div>
        </div>
      )}
      {aviso && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-40 -translate-x-1/2 rounded-full bg-slate-800/95 text-white ring-1 ring-white/15 backdrop-blur px-4 py-2 text-[14px] font-semibold shadow-lg"
        >
          {aviso}
        </div>
      )}

      {dialogo?.tipo === "nuevaCarpeta" && (
        <DialogoNombre
          titulo="Nueva carpeta"
          etiqueta="Nombre de la carpeta"
          inicial=""
          alCerrar={() => setDialogo(null)}
          alAceptar={async (nombre) => {
            const c = await crearCarpeta(nombre);
            setDialogo(null);
            await recargar();
            setFiltro(c.id);
          }}
        />
      )}
      {dialogo?.tipo === "renombrarCarpeta" && (
        <DialogoNombre
          titulo="Renombrar carpeta"
          etiqueta="Nombre de la carpeta"
          inicial={dialogo.carpeta.nombre}
          alCerrar={() => setDialogo(null)}
          alAceptar={async (nombre) => {
            await renombrarCarpeta(dialogo.carpeta.id, nombre);
            setDialogo(null);
            await recargar();
          }}
        />
      )}
      {dialogo?.tipo === "renombrarClip" && (
        <DialogoNombre
          titulo="Renombrar clip"
          etiqueta="Nombre del clip"
          inicial={dialogo.clip.nombre}
          alCerrar={() => setDialogo(null)}
          alAceptar={async (nombre) => {
            await actualizarClip(dialogo.clip.id, { nombre });
            setDialogo(null);
            await recargar();
          }}
        />
      )}
      {dialogo?.tipo === "moverClip" && (
        <Modal titulo={`Mover «${dialogo.clip.nombre}»`} alCerrar={() => setDialogo(null)}>
          <div className="flex flex-col gap-1.5">
            {[{ id: null, nombre: "Sin carpeta" }, ...carpetas].map((c) => (
              <button
                key={c.id ?? "sin"}
                type="button"
                onClick={async () => {
                  await actualizarClip(dialogo.clip.id, { carpetaId: c.id });
                  setDialogo(null);
                  await recargar();
                }}
                className={`flex min-h-12 items-center gap-2 rounded-xl px-3 text-left text-[15px] ${
                  dialogo.clip.carpetaId === c.id
                    ? "bg-amber-400 font-semibold text-white"
                    : "bg-white/8 hover:bg-white/14"
                }`}
              >
                <IconoCarpeta />
                {c.nombre}
              </button>
            ))}
          </div>
        </Modal>
      )}
      {(dialogo?.tipo === "borrarClip" ||
        dialogo?.tipo === "borrarCarpeta" ||
        dialogo?.tipo === "borrarTodo") && (
        <Modal
          titulo={
            dialogo.tipo === "borrarClip"
              ? "¿Borrar el clip?"
              : dialogo.tipo === "borrarCarpeta"
                ? "¿Borrar la carpeta?"
                : "¿Borrar todos los clips?"
          }
          alCerrar={() => setDialogo(null)}
        >
          <p className="text-[15px] text-white/75">
            {dialogo.tipo === "borrarClip"
              ? `«${dialogo.clip.nombre}» se borrará de este dispositivo.`
              : dialogo.tipo === "borrarCarpeta"
                ? `Se borra «${dialogo.carpeta.nombre}». Sus clips no se pierden: pasan a «Sin carpeta».`
                : `Se borran ${clips.length === 1 ? "el clip" : `los ${clips.length} clips`}${carpetas.length ? ` y ${carpetas.length === 1 ? "la carpeta" : `las ${carpetas.length} carpetas`}` : ""}, para empezar de cero. No se puede deshacer (con la cuenta de Google, también en tus otros dispositivos al sincronizar).`}
          </p>
          <div className="flex justify-end gap-2">
            <Boton variante="fantasma" onClick={() => setDialogo(null)}>
              Cancelar
            </Boton>
            <Boton
              variante="principal"
              className="bg-red-500 text-white hover:bg-red-400 active:bg-red-400"
              onClick={async () => {
                if (dialogo.tipo === "borrarClip") await borrarClip(dialogo.clip.id);
                else if (dialogo.tipo === "borrarTodo") {
                  await borrarTodosLosClips();
                  setFiltro("todos");
                } else {
                  await borrarCarpeta(dialogo.carpeta.id);
                  setFiltro("todos");
                }
                setDialogo(null);
                await recargar();
              }}
            >
              Borrar
            </Boton>
          </div>
        </Modal>
      )}
    </div>
  );
}
