"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Pizarra } from "@/core/model/pizarra";
import {
  anadirEjercicios,
  cambiarEjercicio,
  conteoNecesario,
  minutosTotales,
  moverEjercicio,
  quitarEjercicio,
  textoConteo,
  textoMinutos,
  type EjercicioSesion,
  type Sesion,
} from "@/core/sesiones/sesion";
import { registrarGuardador } from "@/storage/autoguardado";
import {
  cargarEjercicios,
  listarEjercicios,
  obtenerMiniaturas,
  type ResumenEjercicio,
} from "@/storage/db";
import { cargarSesion, guardarSesion } from "@/storage/sesiones";
import { Boton } from "../Boton";
import { Modal } from "../Modal";
import { claseEntrada } from "../partidos/comun";
import { navegar } from "../rutas";
import { aISO, deISO } from "./ModuloSesiones";
import { Presentador, type Pantalla } from "../presentacion/Presentacion";
import { pantallasDeSesion } from "../presentacion/pantallasSesion";
import { sacarPdf } from "./pdf";

const ESPERA_MS = 500;
const claseTexto = `${claseEntrada} w-full py-2 leading-snug`;

/** Una sesión de entrenamiento: datos, ejercicios con minutos, material, reglas y consignas, y PDF. */
export function PaginaSesion({ id }: { id: string }) {
  const [sesion, setSesion] = useState<Sesion | null | "no-existe">(null);
  const [docs, setDocs] = useState<Map<string, Pizarra | null>>(new Map());
  const [miniaturas, setMiniaturas] = useState<Map<string, string>>(new Map());
  const [elegir, setElegir] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [haciendoPdf, setHaciendoPdf] = useState(false);
  // Pantallas de la presentación (se preparan al pulsar «Presentar»).
  const [presentando, setPresentando] = useState<Pantalla[] | null>(null);

  // Guardado con un pequeño retardo (cada tecla no escribe en la base de datos).
  const pendiente = useRef<Sesion | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const guardarYa = useCallback(async () => {
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = null;
    const s = pendiente.current;
    pendiente.current = null;
    if (s) await guardarSesion(s);
  }, []);
  useEffect(() => {
    const quitar = registrarGuardador(guardarYa);
    const alOcultar = () => {
      if (document.visibilityState === "hidden") void guardarYa();
    };
    document.addEventListener("visibilitychange", alOcultar);
    return () => {
      quitar();
      document.removeEventListener("visibilitychange", alOcultar);
      void guardarYa();
    };
  }, [guardarYa]);

  const cambiar = useCallback((f: (s: Sesion, ahora: number) => Sesion) => {
    setSesion((prev) => {
      if (!prev || prev === "no-existe") return prev;
      const nueva = f(prev, Date.now());
      pendiente.current = nueva;
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(() => {
        const s = pendiente.current;
        pendiente.current = null;
        if (s) void guardarSesion(s);
      }, ESPERA_MS);
      return nueva;
    });
  }, []);

  const cargarDibujos = useCallback(async (ids: readonly string[]) => {
    const unicos = [...new Set(ids)];
    const [lista, minis] = await Promise.all([cargarEjercicios(unicos), obtenerMiniaturas()]);
    setDocs((prev) => {
      const m = new Map(prev);
      unicos.forEach((i, k) => m.set(i, lista[k] ?? null));
      return m;
    });
    setMiniaturas((prev) => {
      prev.forEach((u) => URL.revokeObjectURL(u));
      return new Map([...minis].map(([i, b]) => [i, URL.createObjectURL(b)]));
    });
  }, []);

  useEffect(() => {
    void cargarSesion(id).then((s) => {
      setSesion(s ?? "no-existe");
      if (s) void cargarDibujos(s.ejercicios.map((e) => e.ejercicioId));
    });
  }, [id, cargarDibujos]);
  useEffect(() => () => miniaturas.forEach((u) => URL.revokeObjectURL(u)), [miniaturas]);

  const material = useMemo(() => {
    if (!sesion || sesion === "no-existe") return "";
    const lista = sesion.ejercicios
      .map((e) => docs.get(e.ejercicioId))
      .filter((d): d is Pizarra => !!d);
    return textoConteo(conteoNecesario(lista));
  }, [sesion, docs]);

  if (sesion === null) return null;
  if (sesion === "no-existe") {
    return (
      <div className="grid h-full place-items-center p-6 text-center text-white/70">
        <div className="flex flex-col items-center gap-3">
          Esta sesión ya no existe.
          <Boton onClick={() => navegar({ vista: "modulo", modulo: "sesiones" })}>
            Volver a Sesiones
          </Boton>
        </div>
      </div>
    );
  }
  const s = sesion;
  const total = minutosTotales(s);

  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid="pagina-sesion"
    >
      <div className="mx-auto flex w-full max-w-[880px] flex-col gap-4 px-3 py-4 sm:px-5">
        <div className="flex items-center gap-2">
          <Boton
            variante="fantasma"
            className="-ml-2"
            onClick={() => navegar({ vista: "modulo", modulo: "sesiones" })}
          >
            ← Sesiones
          </Boton>
        </div>

        <input
          aria-label="Título de la sesión"
          value={s.titulo}
          onChange={(e) => {
            const titulo = e.target.value;
            cambiar((x, ahora) => ({ ...x, titulo, actualizado: ahora }));
          }}
          className="w-full rounded-xl bg-transparent px-2 py-1 text-[24px] leading-tight font-bold tracking-tight hover:bg-white/5 focus:bg-white/8 focus:outline-2 focus:outline-amber-400"
        />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[160px_1fr_120px]">
          <label className="flex flex-col gap-1 text-[13px] text-white/60">
            Fecha
            <input
              type="date"
              value={aISO(s.fecha)}
              onChange={(e) => {
                if (!e.target.value) return;
                const fecha = deISO(e.target.value);
                cambiar((x, ahora) => ({ ...x, fecha, actualizado: ahora }));
              }}
              className={claseEntrada}
            />
          </label>
          <label className="order-3 col-span-2 flex flex-col gap-1 text-[13px] text-white/60 sm:order-none sm:col-span-1">
            Equipo
            <input
              value={s.equipo}
              placeholder="Alevín A"
              onChange={(e) => {
                const equipo = e.target.value;
                cambiar((x, ahora) => ({ ...x, equipo, actualizado: ahora }));
              }}
              className={claseEntrada}
            />
          </label>
          <label className="flex flex-col gap-1 text-[13px] text-white/60">
            Jugadores
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={s.jugadores ?? ""}
              onChange={(e) => {
                const n = Number(e.target.value);
                const jugadores = e.target.value && n > 0 ? Math.round(n) : null;
                cambiar((x, ahora) => ({ ...x, jugadores, actualizado: ahora }));
              }}
              className={claseEntrada}
            />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-[13px] text-white/60">
          Objetivo
          <textarea
            rows={2}
            value={s.objetivo}
            onChange={(e) => {
              const objetivo = e.target.value;
              cambiar((x, ahora) => ({ ...x, objetivo, actualizado: ahora }));
            }}
            className={claseTexto}
          />
        </label>

        <section
          className="flex flex-col gap-2 rounded-2xl bg-white/6 p-4 ring-1 ring-white/10"
          data-testid="resumen-sesion"
        >
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[13px] text-white/60">Tiempo total</span>
            <span className="text-[22px] font-bold text-amber-200" data-testid="tiempo-total">
              {textoMinutos(total)}
            </span>
            <span className="text-[14px] text-white/60">
              · {s.ejercicios.length} {s.ejercicios.length === 1 ? "ejercicio" : "ejercicios"}
            </span>
          </div>
          <div className="text-[14px] leading-snug" data-testid="material-necesario">
            <span className="text-white/60">Material necesario: </span>
            {material || (
              <span className="text-white/45">añade ejercicios con material dibujado</span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap gap-2">
            <Boton variante="principal" onClick={() => setElegir(true)}>
              + Añadir ejercicios
            </Boton>
            <Boton
              disabled={s.ejercicios.length === 0 || haciendoPdf}
              onClick={async () => {
                setHaciendoPdf(true);
                setAviso(null);
                try {
                  await guardarYa();
                  const lista = s.ejercicios.map((e) => docs.get(e.ejercicioId) ?? null);
                  setAviso(await sacarPdf(s, lista));
                } catch {
                  setAviso("No se ha podido hacer el PDF.");
                } finally {
                  setHaciendoPdf(false);
                }
              }}
            >
              {haciendoPdf ? "Haciendo el PDF…" : "PDF para imprimir o WhatsApp"}
            </Boton>
            <Boton
              disabled={s.ejercicios.length === 0}
              onClick={() =>
                setPresentando(
                  pantallasDeSesion(
                    s,
                    s.ejercicios.map((e) => docs.get(e.ejercicioId) ?? null),
                  ),
                )
              }
            >
              Presentar
            </Boton>
          </div>
          {aviso && (
            <p role="status" className="text-[14px] text-white/75">
              {aviso}
            </p>
          )}
        </section>

        {s.ejercicios.length === 0 ? (
          <div className="rounded-3xl bg-white/5 p-8 text-center text-[15px] text-white/60">
            Pulsa «+ Añadir ejercicios» y elige ejercicios de tu pizarra.
          </div>
        ) : (
          <ol className="flex flex-col gap-3">
            {s.ejercicios.map((e, i) => (
              <TarjetaEjercicio
                // El mismo ejercicio puede estar dos veces: la clave lleva la posición.
                key={`${e.ejercicioId}-${i}`}
                e={e}
                i={i}
                n={s.ejercicios.length}
                doc={docs.get(e.ejercicioId)}
                miniatura={miniaturas.get(e.ejercicioId)}
                alCambiar={(c) => cambiar((x, ahora) => cambiarEjercicio(x, i, c, ahora))}
                alMover={(d) => cambiar((x, ahora) => moverEjercicio(x, i, d, ahora))}
                alQuitar={() => cambiar((x, ahora) => quitarEjercicio(x, i, ahora))}
              />
            ))}
          </ol>
        )}

        <label className="flex flex-col gap-1 text-[13px] text-white/60">
          Notas de la sesión
          <textarea
            rows={2}
            value={s.notas}
            onChange={(e) => {
              const notas = e.target.value;
              cambiar((x, ahora) => ({ ...x, notas, actualizado: ahora }));
            }}
            className={claseTexto}
          />
        </label>
        <div className="h-6" />
      </div>

      {presentando && (
        <Presentador
          titulo={s.titulo}
          pantallas={presentando}
          alSalir={() => setPresentando(null)}
        />
      )}
      {elegir && (
        <ElegirEjercicios
          alCerrar={() => setElegir(false)}
          alElegir={async (ids) => {
            setElegir(false);
            const elegidos = (await cargarEjercicios(ids)).filter((d): d is Pizarra => !!d);
            setDocs((prev) => {
              const m = new Map(prev);
              elegidos.forEach((d) => m.set(d.id, d));
              return m;
            });
            cambiar((x, ahora) => anadirEjercicios(x, elegidos, ahora));
          }}
        />
      )}
    </div>
  );
}

function TarjetaEjercicio({
  e,
  i,
  n,
  doc,
  miniatura,
  alCambiar,
  alMover,
  alQuitar,
}: {
  e: EjercicioSesion;
  i: number;
  n: number;
  doc: Pizarra | null | undefined;
  miniatura: string | undefined;
  alCambiar: (c: Partial<Omit<EjercicioSesion, "ejercicioId">>) => void;
  alMover: (d: -1 | 1) => void;
  alQuitar: () => void;
}) {
  const nombre = doc === undefined ? "…" : doc === null ? "(ejercicio borrado)" : doc.nombre;
  return (
    <li
      className="flex flex-col gap-3 rounded-2xl bg-white/6 p-3 ring-1 ring-white/10"
      data-testid="ejercicio-sesion"
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          disabled={!doc}
          onClick={() => doc && navegar({ vista: "ejercicio", id: doc.id })}
          className="relative h-[72px] w-[108px] shrink-0 overflow-hidden rounded-lg bg-[#2c5a3b] ring-1 ring-white/10 sm:h-[86px] sm:w-[132px]"
          aria-label={`Abrir ${nombre} en la pizarra`}
        >
          {miniatura && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={miniatura} alt="" className="h-full w-full object-cover" draggable={false} />
          )}
          <span className="absolute top-1 left-1 grid h-6 min-w-6 place-items-center rounded-full bg-amber-400 px-1 text-[13px] font-bold shadow">
            {i + 1}
          </span>
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-[16px] leading-snug font-semibold break-words">{nombre}</span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <label className="flex items-center gap-2 text-[14px] text-white/70">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                aria-label={`Minutos de ${nombre}`}
                value={e.minutos}
                onChange={(ev) => {
                  const m = Math.max(0, Math.round(Number(ev.target.value) || 0));
                  alCambiar({ minutos: m });
                }}
                className={`${claseEntrada} w-16 px-1 text-center`}
              />
              min
            </label>
            <div className="ml-auto flex gap-1">
              <button
                type="button"
                aria-label={`Subir ${nombre}`}
                disabled={i === 0}
                onClick={() => alMover(-1)}
                className="grid h-11 w-10 place-items-center rounded-xl bg-white/10 text-[18px] hover:bg-white/18 disabled:opacity-30"
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={`Bajar ${nombre}`}
                disabled={i === n - 1}
                onClick={() => alMover(1)}
                className="grid h-11 w-10 place-items-center rounded-xl bg-white/10 text-[18px] hover:bg-white/18 disabled:opacity-30"
              >
                ↓
              </button>
              <button
                type="button"
                aria-label={`Quitar ${nombre} de la sesión`}
                onClick={alQuitar}
                className="grid h-11 w-10 place-items-center rounded-xl text-[18px] text-white/70 hover:bg-white/10"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Campo
          etiqueta="Material"
          valor={e.material}
          ayuda="Petos, conos, balones…"
          alCambiar={(material) => alCambiar({ material })}
        />
        <Campo
          etiqueta="Reglas"
          valor={e.reglas}
          ayuda="Ej.: dos toques, el gol vale doble…"
          alCambiar={(reglas) => alCambiar({ reglas })}
        />
        <Campo
          etiqueta="Consignas"
          valor={e.consignas}
          ayuda="Qué corregir: perfilarse, apoyos…"
          alCambiar={(consignas) => alCambiar({ consignas })}
        />
      </div>
    </li>
  );
}

function Campo({
  etiqueta,
  valor,
  ayuda,
  alCambiar,
}: {
  etiqueta: string;
  valor: string;
  ayuda: string;
  alCambiar: (v: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-[13px] text-white/60">
      {etiqueta}
      <textarea
        rows={2}
        value={valor}
        placeholder={ayuda}
        onChange={(e) => alCambiar(e.target.value)}
        className={`${claseTexto} text-[15px] sm:min-h-[5.5rem]`}
      />
    </label>
  );
}

function ElegirEjercicios({
  alCerrar,
  alElegir,
}: {
  alCerrar: () => void;
  alElegir: (ids: string[]) => void;
}) {
  const [lista, setLista] = useState<ResumenEjercicio[] | null>(null);
  const [minis, setMinis] = useState<Map<string, string>>(new Map());
  const [elegidos, setElegidos] = useState<string[]>([]);
  const [busqueda, setBusqueda] = useState("");
  useEffect(() => {
    void Promise.all([listarEjercicios(), obtenerMiniaturas()]).then(([l, m]) => {
      setLista(l);
      setMinis(new Map([...m].map(([i, b]) => [i, URL.createObjectURL(b)])));
    });
  }, []);
  useEffect(() => () => minis.forEach((u) => URL.revokeObjectURL(u)), [minis]);
  const q = busqueda.trim().toLowerCase();
  const visibles = (lista ?? []).filter(
    (e) => !q || e.nombre.toLowerCase().includes(q) || e.descripcion.toLowerCase().includes(q),
  );
  return (
    <Modal titulo="Añadir ejercicios" alCerrar={alCerrar}>
      {lista && lista.length > 6 && (
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar…"
          aria-label="Buscar ejercicio"
          className={claseEntrada}
        />
      )}
      {lista === null ? null : lista.length === 0 ? (
        <p className="text-[15px] text-white/65">
          Aún no tienes ejercicios. Créalos en la Pizarra táctica y vuelve aquí.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5" data-testid="lista-elegir-ejercicios">
          {visibles.map((e) => {
            const orden = elegidos.indexOf(e.id);
            return (
              <li key={e.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl p-1.5 hover:bg-white/8 has-[:checked]:bg-white/10">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[#b0333b]"
                    checked={orden >= 0}
                    onChange={(ev) =>
                      setElegidos((prev) =>
                        ev.target.checked ? [...prev, e.id] : prev.filter((x) => x !== e.id),
                      )
                    }
                  />
                  <span className="h-12 w-[72px] shrink-0 overflow-hidden rounded-md bg-[#2c5a3b]">
                    {minis.get(e.id) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={minis.get(e.id)} alt="" className="h-full w-full object-cover" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-medium">{e.nombre}</span>
                    <span className="block truncate text-[12px] text-white/50">
                      {e.tipo === "tactica" ? "Táctica" : "Entrenamiento"}
                      {e.pasos > 1 ? ` · ${e.pasos} pasos` : ""}
                    </span>
                  </span>
                  {orden >= 0 && (
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-amber-400 text-[13px] font-bold">
                      {orden + 1}
                    </span>
                  )}
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <div className="sticky bottom-0 -mx-5 -mb-5 flex justify-end gap-2 bg-slate-900 px-5 pt-2 pb-4">
        <Boton variante="fantasma" onClick={alCerrar}>
          Cancelar
        </Boton>
        <Boton
          variante="principal"
          disabled={elegidos.length === 0}
          onClick={() => alElegir(elegidos)}
        >
          {elegidos.length === 0 ? "Añadir" : `Añadir ${elegidos.length}`}
        </Boton>
      </div>
    </Modal>
  );
}
