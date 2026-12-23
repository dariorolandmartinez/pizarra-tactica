"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  TIPOS_EJERCICIO,
  crearPizarraVacia,
  esAMedida,
  nombreCampo,
  type TipoEjercicio,
} from "@/core/model/pizarra";
import { listarPlantillas } from "@/storage/plantillas";
import {
  borrarEjercicio,
  cargarEjercicio,
  duplicarEjercicio,
  guardarAjuste,
  guardarEjercicio,
  leerAjuste,
  listarEjercicios,
  obtenerMiniaturas,
  type ResumenEjercicio,
} from "@/storage/db";
import { Boton } from "../Boton";
import { DialogoFicha, type DatosFicha } from "../editor/DialogoFicha";
import { haceCuanto } from "../fechas";
import { SelectorMedia } from "../analisis/SelectorMedia";
import { exportarEjercicio, importarArchivoEjercicio } from "../archivoEjercicio";
import {
  IconoDuplicar,
  IconoBorrar,
  IconoDescargar,
  IconoMas,
  IconoMedia,
  IconoPresentar,
} from "../iconos";
import { Presentacion } from "../presentacion/Presentacion";
import type { Pizarra } from "@/core/model/pizarra";
import { Modal } from "../Modal";
import { navegar } from "../rutas";
import { Plantillas } from "./Plantillas";

type Filtro = "todos" | TipoEjercicio | "plantillas";

const COLOR_TIPO: Record<TipoEjercicio, string> = {
  entrenamiento: "bg-sky-400/20 text-sky-200",
  tactica: "bg-amber-400/20 text-amber-200",
};

function Tarjeta({
  e,
  miniatura,
  alDuplicar,
  alExportar,
  alPresentar,
  alBorrar,
}: {
  e: ResumenEjercicio;
  miniatura: string | undefined;
  alPresentar: () => void;
  alDuplicar: () => void;
  alExportar: () => void;
  alBorrar: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const campo = nombreCampo(e.campo);
  return (
    <article className="relative flex flex-col overflow-hidden rounded-2xl bg-slate-900/90 shadow-lg ring-1 ring-white/10">
      <button
        type="button"
        onClick={() => navegar({ vista: "ejercicio", id: e.id })}
        className="flex flex-1 flex-col text-left focus-visible:outline-2 focus-visible:outline-amber-300"
        aria-label={`Abrir ${e.nombre}`}
      >
        <div className="aspect-[16/10] w-full bg-[#23432f]">
          {miniatura ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={miniatura} alt="" className="h-full w-full object-cover" draggable={false} />
          ) : (
            <div className="grid h-full place-items-center text-[13px] text-white/50">
              Sin vista previa
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-3.5">
          <span
            className={`w-fit rounded-md px-2 py-0.5 text-[12px] font-semibold ${COLOR_TIPO[e.tipo]}`}
          >
            {TIPOS_EJERCICIO[e.tipo].nombre}
          </span>
          <h3 className="line-clamp-2 text-[16px] leading-snug font-semibold text-white">
            {e.nombre}
          </h3>
          {e.descripcion && (
            <p className="line-clamp-2 text-[13px] leading-snug text-white/60">{e.descripcion}</p>
          )}
          <p className="mt-auto pt-1 text-[12px] text-white/45">
            {campo} · {e.pasos} {e.pasos === 1 ? "paso" : "pasos"} · {haceCuanto(e.modificada)}
          </p>
        </div>
      </button>
      <button
        type="button"
        aria-label={`Opciones de ${e.nombre}`}
        onClick={() => setMenu((v) => !v)}
        className="absolute top-2 right-2 grid h-10 w-10 place-items-center rounded-xl bg-slate-950/70 text-white backdrop-blur hover:bg-slate-950/90"
      >
        <IconoMas />
      </button>
      {menu && (
        <>
          <div className="fixed inset-0 z-30" onPointerDown={() => setMenu(false)} />
          <div
            role="menu"
            className="absolute top-14 right-2 z-40 flex w-48 flex-col gap-1 rounded-2xl bg-slate-800 p-1.5 shadow-2xl ring-1 ring-white/10"
          >
            <button
              role="menuitem"
              type="button"
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-[15px] text-white hover:bg-white/10"
              onClick={() => {
                setMenu(false);
                alPresentar();
              }}
            >
              <IconoPresentar /> Presentar
            </button>
            <button
              role="menuitem"
              type="button"
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-[15px] text-white hover:bg-white/10"
              onClick={() => {
                setMenu(false);
                alDuplicar();
              }}
            >
              <IconoDuplicar /> Duplicar
            </button>
            <button
              role="menuitem"
              type="button"
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-[15px] text-white hover:bg-white/10"
              onClick={() => {
                setMenu(false);
                alExportar();
              }}
            >
              <IconoDescargar /> Exportar a archivo
            </button>
            <button
              role="menuitem"
              type="button"
              className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-[15px] text-red-200 hover:bg-white/10"
              onClick={() => {
                setMenu(false);
                alBorrar();
              }}
            >
              <IconoBorrar /> Borrar
            </button>
          </div>
        </>
      )}
    </article>
  );
}

export default function Biblioteca() {
  const [ejercicios, setEjercicios] = useState<ResumenEjercicio[] | null>(null);
  const [miniaturas, setMiniaturas] = useState<Map<string, string>>(new Map());
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [nuevo, setNuevo] = useState<TipoEjercicio | null>(null);
  const [campoInicial, setCampoInicial] = useState<DatosFicha["campo"]>("f7");
  const [aBorrar, setABorrar] = useState<ResumenEjercicio | null>(null);
  const [presentar, setPresentar] = useState<Pizarra | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nPlantillas, setNPlantillas] = useState(0);

  const recargar = useCallback(async () => {
    try {
      const [lista, minis, plantillas] = await Promise.all([
        listarEjercicios(),
        obtenerMiniaturas(),
        listarPlantillas(),
      ]);
      setEjercicios(lista);
      setNPlantillas(plantillas.length);
      setMiniaturas((previas) => {
        previas.forEach((u) => URL.revokeObjectURL(u));
        return new Map([...minis].map(([id, b]) => [id, URL.createObjectURL(b)]));
      });
    } catch {
      setEjercicios([]);
      setError("No se puede leer el almacenamiento de este navegador.");
    }
  }, []);

  useEffect(() => {
    // Carga inicial desde IndexedDB (sistema externo).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recargar();
    void leerAjuste<DatosFicha["campo"]>("ultimoCampo", "f7").then(setCampoInicial);
  }, [recargar]);

  useEffect(() => () => miniaturas.forEach((u) => URL.revokeObjectURL(u)), [miniaturas]);

  const cuenta = useMemo(() => {
    const l = ejercicios ?? [];
    return {
      todos: l.length,
      entrenamiento: l.filter((e) => e.tipo === "entrenamiento").length,
      tactica: l.filter((e) => e.tipo === "tactica").length,
      plantillas: nPlantillas,
    };
  }, [ejercicios, nPlantillas]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (ejercicios ?? []).filter(
      (e) =>
        (filtro === "todos" || e.tipo === filtro) &&
        (!q || e.nombre.toLowerCase().includes(q) || e.descripcion.toLowerCase().includes(q)),
    );
  }, [ejercicios, filtro, busqueda]);

  const crear = async (d: DatosFicha) => {
    const doc = crearPizarraVacia(d.campo, {
      nombre: d.nombre,
      tipo: d.tipo,
      descripcion: d.descripcion,
      medidas: esAMedida(d.campo) ? d.medidas : undefined,
    });
    await guardarEjercicio(doc);
    await guardarAjuste("ultimoCampo", d.campo);
    navegar({ vista: "ejercicio", id: doc.id });
  };

  const pestanas: ReadonlyArray<{ id: Filtro; etiqueta: string }> = [
    { id: "todos", etiqueta: "Todos" },
    { id: "entrenamiento", etiqueta: TIPOS_EJERCICIO.entrenamiento.plural },
    { id: "tactica", etiqueta: TIPOS_EJERCICIO.tactica.plural },
    { id: "plantillas", etiqueta: "Plantillas" },
  ];

  const importar = async (f: File) => {
    setError(null);
    const nuevo = await importarArchivoEjercicio(f).catch(() => null);
    if (!nuevo) {
      setError("Ese archivo no es un ejercicio de esta app.");
      return;
    }
    setAviso(`Importado como ejercicio nuevo: «${nuevo.nombre}».`);
    setFiltro("todos");
    await recargar();
  };

  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain bg-fondo text-white select-none"
      data-testid="biblioteca"
    >
      <div
        className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-3 pb-10 sm:px-5"
        style={{ paddingTop: 16 }}
      >
        <header className="flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-[28px] leading-tight font-bold tracking-tight">
            Mis ejercicios
          </h1>
          <SelectorMedia alError={setError}>
            {(abrir) => (
              <Boton onClick={abrir} aria-label="Abrir vídeo o imagen para explicar">
                <IconoMedia />
                <span className="hidden sm:inline">Vídeo o imagen</span>
              </Boton>
            )}
          </SelectorMedia>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-white/8 px-3 text-[15px] font-semibold hover:bg-white/14">
            Importar
            <input
              type="file"
              accept=".pizarra,.json,application/json"
              className="hidden"
              aria-label="Importar ejercicio de un archivo"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void importar(f);
              }}
            />
          </label>
          <Boton
            variante="principal"
            onClick={() => setNuevo(filtro === "tactica" ? "tactica" : "entrenamiento")}
          >
            + Nuevo
          </Boton>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            className="flex max-w-full gap-1 overflow-x-auto overscroll-x-contain rounded-2xl bg-white/6 p-1"
          >
            {pestanas.map((p) => (
              <button
                key={p.id}
                role="tab"
                type="button"
                aria-selected={filtro === p.id}
                onClick={() => setFiltro(p.id)}
                className={`min-h-10 shrink-0 rounded-xl px-3 text-[14px] font-semibold whitespace-nowrap transition-colors ${
                  filtro === p.id ? "bg-white/15 text-white" : "text-white/65 hover:bg-white/8"
                }`}
              >
                {p.etiqueta}
                <span className="ml-1.5 text-white/45 tabular-nums">{cuenta[p.id]}</span>
              </button>
            ))}
          </div>
          {(ejercicios?.length ?? 0) > 0 && (
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre o descripción"
              aria-label="Buscar"
              className="h-11 min-w-0 flex-1 basis-56 rounded-xl bg-white/8 px-3 text-[16px] text-white outline-none select-text placeholder:text-white/40 focus:ring-2 focus:ring-amber-400"
            />
          )}
        </div>

        {error && <p className="rounded-xl bg-red-500/15 p-3 text-[14px] text-red-200">{error}</p>}
        {aviso && (
          <p
            role="status"
            className="rounded-xl bg-emerald-500/10 p-3 text-[14px] text-emerald-200"
          >
            {aviso}
          </p>
        )}

        {filtro === "plantillas" ? (
          <Plantillas
            alCambiar={() => void listarPlantillas().then((l) => setNPlantillas(l.length))}
          />
        ) : ejercicios === null ? (
          <p className="py-16 text-center text-white/60">Cargando…</p>
        ) : ejercicios.length === 0 ? (
          <section className="flex flex-col items-center gap-4 rounded-3xl bg-white/5 px-6 py-14 text-center">
            <h2 className="text-[20px] font-semibold">Aún no tienes ejercicios</h2>
            <p className="max-w-md text-white/65">
              Crea un entrenamiento o una táctica, ponle nombre y descripción, coloca jugadores y
              material, y añade pasos para animar los movimientos.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Boton variante="principal" onClick={() => setNuevo("entrenamiento")}>
                Nuevo entrenamiento
              </Boton>
              <Boton onClick={() => setNuevo("tactica")}>Nueva táctica</Boton>
            </div>
          </section>
        ) : visibles.length === 0 ? (
          <p className="py-12 text-center text-white/60">No hay ejercicios que coincidan.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibles.map((e) => (
              <Tarjeta
                key={e.id}
                e={e}
                miniatura={miniaturas.get(e.id)}
                alDuplicar={() => void duplicarEjercicio(e.id).then(recargar)}
                alExportar={() =>
                  void cargarEjercicio(e.id).then(async (doc) => {
                    if (doc) setAviso(await exportarEjercicio(doc));
                  })
                }
                alPresentar={() =>
                  void cargarEjercicio(e.id).then((doc) => doc && setPresentar(doc))
                }
                alBorrar={() => setABorrar(e)}
              />
            ))}
          </div>
        )}

        <footer className="pt-6 text-center text-[13px] text-white/40">
          Se guarda en este dispositivo.{" "}
          <Link href="/prototipo/" className="underline underline-offset-2 hover:text-white/70">
            Prueba técnica de vídeo
          </Link>
        </footer>
      </div>

      {nuevo && (
        <DialogoFicha
          modo="crear"
          inicial={{
            tipo: nuevo,
            nombre: "",
            descripcion: "",
            campo: campoInicial,
            medidas: { largo: 40, ancho: 30 },
          }}
          alCerrar={() => setNuevo(null)}
          alAceptar={(d) => void crear(d)}
        />
      )}
      {presentar && <Presentacion doc={presentar} alSalir={() => setPresentar(null)} />}
      {aBorrar && (
        <Modal titulo="¿Borrar ejercicio?" alCerrar={() => setABorrar(null)}>
          <p className="text-white/75">
            Se borrará «{aBorrar.nombre}» de este dispositivo. No se puede deshacer.
          </p>
          <div className="flex justify-end gap-2">
            <Boton variante="fantasma" onClick={() => setABorrar(null)}>
              Cancelar
            </Boton>
            <Boton
              className="bg-red-500! text-white!"
              onClick={() => {
                const id = aBorrar.id;
                setABorrar(null);
                void borrarEjercicio(id).then(recargar);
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
