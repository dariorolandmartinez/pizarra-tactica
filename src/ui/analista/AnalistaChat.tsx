"use client";

import { useEffect, useRef, useState } from "react";
import { informeATexto, type Informe } from "@/core/analista/informe";
import type { Patron } from "@/core/analista/patrones";
import {
  responder,
  SUGERENCIAS_PARTIDO,
  SUGERENCIAS_TODOS,
  type Respuesta,
  type Tabla,
} from "@/core/analista/responder";
import type { Evento, Partido } from "@/core/partidos/partido";
import { aNombreDeArchivo, descargar } from "@/export/guardar";
import { escuchar, vozDisponible } from "@/input/voz";
import { Boton } from "../Boton";
import { IconoAsistente, IconoMicrofono } from "../iconos";
import { ListaJugadas } from "../partidos/accionesJugadas";
import { fechaCorta } from "../partidos/comun";
import { navegar } from "../rutas";
import { crearAnalisis } from "@/core/analista/guardado";
import { guardarAnalisis } from "@/storage/analisis";
import { useCambiosPartido } from "@/store/cambiosPartido";
import { relojMs } from "../reloj";
import { crearEjercicioRecomendado } from "./crearEjercicio";

interface Mensaje {
  readonly id: number;
  readonly de: "tu" | "analista";
  readonly texto: string;
  readonly respuesta?: Respuesta;
}

/** Respuestas que merece la pena guardar (no la ayuda ni los «no hay datos»). */
const guardable = (r: Respuesta) =>
  !!(r.tabla || r.patrones?.length || r.informe || r.jugadas?.length) || r.texto.length > 0;

function VistaTabla({ tabla }: { tabla: Tabla }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[320px] text-[14px]">
        <thead>
          <tr className="text-[12px] tracking-wide text-white/50 uppercase">
            {tabla.columnas.map((c, i) => (
              <th key={i} className={`pb-1 font-semibold ${i === 0 ? "text-left" : "text-center"}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tabla.filas.map((f, i) => (
            <tr key={i} className="border-t border-white/8">
              {f.map((v, j) => (
                <td
                  key={j}
                  className={`py-1.5 tabular-nums ${j === 0 ? "text-left text-white/80" : "text-center font-semibold"}`}
                >
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Jugadas de una respuesta, agrupadas por partido (cada grupo con sus botones de vídeo). */
function JugadasRespuesta({
  jugadas,
  partidos,
}: {
  jugadas: readonly Evento[];
  partidos: readonly Partido[];
}) {
  const [abiertas, setAbiertas] = useState(false);
  if (jugadas.length === 0) return null;
  const grupos = partidos
    .map((p) => ({ p, ev: jugadas.filter((e) => e.partidoId === p.id) }))
    .filter((g) => g.ev.length > 0);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setAbiertas((v) => !v)}
        className="self-start rounded-xl bg-white/8 px-3 py-2 text-[14px] font-semibold hover:bg-white/14"
        aria-expanded={abiertas}
      >
        {abiertas ? "Ocultar" : "Ver"} las {jugadas.length}{" "}
        {jugadas.length === 1 ? "jugada" : "jugadas"}
      </button>
      {abiertas &&
        grupos.map(({ p, ev }) => (
          <div key={p.id} className="flex flex-col gap-1.5">
            {grupos.length > 1 && (
              <button
                type="button"
                onClick={() => navegar({ vista: "partido", id: p.id })}
                className="self-start text-[13px] font-semibold text-amber-200 underline underline-offset-2"
              >
                vs {p.rival} · {fechaCorta(p.fecha)}
              </button>
            )}
            <ListaJugadas partido={p} jugadas={ev} maximo={30} />
          </div>
        ))}
    </div>
  );
}

function VistaPatron({ patron, partidos }: { patron: Patron; partidos: readonly Partido[] }) {
  const color =
    patron.tono === "bien"
      ? "ring-emerald-400/30 bg-emerald-500/10"
      : patron.tono === "mal"
        ? "ring-red-400/30 bg-red-500/10"
        : "ring-amber-300/25 bg-amber-400/10";
  return (
    <div className={`flex flex-col gap-2 rounded-2xl p-3 ring-1 ${color}`} data-testid="patron">
      {patron.tono !== "info" && <h4 className="text-[15px] font-semibold">{patron.titulo}</h4>}
      <p className="text-[14px] text-white/85">{patron.descripcion}</p>
      <JugadasRespuesta jugadas={patron.jugadas} partidos={partidos} />
    </div>
  );
}

function VistaInforme({
  informe,
  partidos,
  campo,
}: {
  informe: Informe;
  partidos: readonly Partido[];
  campo: "f7" | "f11";
}) {
  const [copiado, setCopiado] = useState(false);
  const bloque = (titulo: string, xs: readonly string[], color: string) =>
    xs.length > 0 && (
      <section className="flex flex-col gap-1">
        <h4 className={`text-[13px] font-semibold tracking-wide uppercase ${color}`}>{titulo}</h4>
        <ul className="flex flex-col gap-1">
          {xs.map((x) => (
            <li key={x} className="text-[14px] text-white/85">
              • {x}
            </li>
          ))}
        </ul>
      </section>
    );
  const texto = informeATexto(informe);
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-white/5 p-3" data-testid="informe">
      {informe.resumen.length > 0 && (
        <h3 className="text-[16px] font-semibold">
          {informe.titulo} · {informe.resultado}
        </h3>
      )}
      {bloque("Resumen", informe.resumen, "text-white/55")}
      {bloque("Lo que funcionó", informe.fuertes, "text-emerald-300")}
      {bloque("A mejorar", informe.mejorar, "text-red-300")}
      {bloque("Jugadores", informe.jugadores, "text-sky-300")}
      {informe.patrones.length > 0 && (
        <section className="flex flex-col gap-2">
          <h4 className="text-[13px] font-semibold tracking-wide text-amber-200 uppercase">
            Patrones
          </h4>
          {informe.patrones.map((p) => (
            <VistaPatron key={p.id} patron={p} partidos={partidos} />
          ))}
        </section>
      )}
      {informe.recomendaciones.length > 0 && (
        <section className="flex flex-col gap-2">
          <h4 className="text-[13px] font-semibold tracking-wide text-white/55 uppercase">
            Ejercicios recomendados
          </h4>
          {informe.recomendaciones.map((r) => (
            <div
              key={r.titulo}
              className="flex flex-wrap items-center gap-2 rounded-xl bg-white/5 p-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{r.titulo}</p>
                <p className="text-[13px] text-white/65">{r.texto}</p>
              </div>
              <Boton onClick={() => void crearEjercicioRecomendado(r, campo)}>
                Crear en la pizarra
              </Boton>
            </div>
          ))}
        </section>
      )}
      {informe.resumen.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <Boton
            variante="fantasma"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(texto);
                setCopiado(true);
              } catch {
                setCopiado(false);
              }
            }}
          >
            {copiado ? "Copiado" : "Copiar informe"}
          </Boton>
          <Boton
            variante="fantasma"
            onClick={() =>
              descargar(
                new Blob([texto], { type: "text/plain;charset=utf-8" }),
                `${aNombreDeArchivo(informe.titulo, "informe")}.txt`,
              )
            }
          >
            Descargar informe
          </Boton>
        </div>
      )}
    </div>
  );
}

/** Contenido de una respuesta del analista (también para los análisis guardados). */
export function VistaRespuesta({
  respuesta,
  partidos,
  campo,
}: {
  respuesta: Respuesta;
  partidos: readonly Partido[];
  campo: "f7" | "f11";
}) {
  return (
    <>
      {respuesta.texto.map((t) => (
        <p key={t} className="text-[15px] text-white/90">
          {t}
        </p>
      ))}
      {respuesta.tabla && <VistaTabla tabla={respuesta.tabla} />}
      {respuesta.patrones?.map((p) => (
        <VistaPatron key={p.id} patron={p} partidos={partidos} />
      ))}
      {respuesta.informe && (
        <VistaInforme informe={respuesta.informe} partidos={partidos} campo={campo} />
      )}
      {respuesta.jugadas && <JugadasRespuesta jugadas={respuesta.jugadas} partidos={partidos} />}
    </>
  );
}

/**
 * «Analista IA»: chat que responde preguntas sobre los partidos etiquetados, busca patrones y
 * hace el informe. Todo se calcula en el dispositivo con los datos reales.
 */
export function AnalistaChat({
  partidos,
  eventos,
  partidoInicial,
  conSelector,
  titulo = "Analista IA",
}: {
  partidos: readonly Partido[];
  eventos: readonly Evento[];
  partidoInicial: string | null;
  conSelector: boolean;
  titulo?: string;
}) {
  const [alcance, setAlcance] = useState<string | null>(partidoInicial);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [entrada, setEntrada] = useState("");
  const [escuchando, setEscuchando] = useState(false);
  const [guardados, setGuardados] = useState<ReadonlySet<number>>(new Set());
  const parar = useRef<(() => void) | null>(null);
  const finRef = useRef<HTMLDivElement>(null);
  const contador = useRef(0);
  const hayVoz = vozDisponible();
  const partidoActual = partidos.find((p) => p.id === alcance);
  const campo = partidoActual?.campo ?? partidos[0]?.campo ?? "f7";
  const sugerencias = alcance ? SUGERENCIAS_PARTIDO : SUGERENCIAS_TODOS;

  useEffect(() => () => parar.current?.(), []);
  useEffect(() => {
    finRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [mensajes.length]);

  const preguntar = (texto: string) => {
    const t = texto.trim();
    if (!t) return;
    const respuesta = responder(t, { partidos, eventos, partidoId: alcance });
    const id = contador.current;
    contador.current += 2;
    setMensajes((m) => [
      ...m,
      { id, de: "tu", texto: t },
      { id: id + 1, de: "analista", texto: t, respuesta },
    ]);
    setEntrada("");
  };

  const dictar = () => {
    if (escuchando) {
      parar.current?.();
      return;
    }
    setEscuchando(true);
    let ultimo = "";
    parar.current = escuchar(
      (t) => {
        ultimo = t;
        setEntrada(t);
      },
      () => {
        setEscuchando(false);
        parar.current = null;
        if (ultimo) preguntar(ultimo);
      },
    );
  };

  return (
    <div className="flex flex-col gap-3" data-testid="analista">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/5 p-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-400 text-slate-950">
          <IconoAsistente />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold">{titulo}</p>
          <p className="text-[12px] text-white/55">
            Responde con las jugadas del partido (las que saca la IA del vídeo y las que marcas tú).
          </p>
        </div>
        {conSelector && (
          <select
            aria-label="Partido que analizar"
            value={alcance ?? "todos"}
            onChange={(e) => setAlcance(e.target.value === "todos" ? null : e.target.value)}
            className="min-h-11 rounded-xl bg-white/10 px-3 text-[14px] text-white"
          >
            <option value="todos" className="bg-slate-900">
              Todos los partidos ({partidos.length})
            </option>
            {partidos.map((p) => (
              <option key={p.id} value={p.id} className="bg-slate-900">
                vs {p.rival} · {fechaCorta(p.fecha)}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex flex-col gap-3" aria-live="polite">
        {mensajes.length === 0 && (
          <div className="rounded-2xl bg-white/5 p-4 text-[14px] text-white/75">
            Pregúntame lo que quieras sobre {alcance ? "este partido" : "tus partidos"}: cuántas
            jugadas de un tipo hubo, quién hace más, en qué tramo, que compare las partes, qué
            patrones se repiten o que te haga el informe con ejercicios para la pizarra.
          </div>
        )}
        {mensajes.map((m) =>
          m.de === "tu" ? (
            <div
              key={m.id}
              className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-amber-400 px-3.5 py-2 text-[15px] text-slate-950"
            >
              {m.texto}
            </div>
          ) : (
            <div
              key={m.id}
              className="flex max-w-full flex-col gap-2.5 self-start rounded-2xl rounded-bl-md bg-slate-900 p-3.5 ring-1 ring-white/10 sm:max-w-[92%]"
              data-testid="respuesta-analista"
            >
              {m.respuesta && (
                <VistaRespuesta respuesta={m.respuesta} partidos={partidos} campo={campo} />
              )}
              {alcance && m.respuesta && !m.respuesta.sugerencias && guardable(m.respuesta) && (
                <button
                  type="button"
                  disabled={guardados.has(m.id)}
                  onClick={async () => {
                    await guardarAnalisis(crearAnalisis(alcance, m.texto, m.respuesta!, relojMs()));
                    useCambiosPartido.getState().avisar();
                    setGuardados((g) => new Set(g).add(m.id));
                  }}
                  className="self-start rounded-xl bg-white/8 px-3 py-2 text-[13px] font-semibold text-amber-200 hover:bg-white/14 disabled:text-emerald-300"
                >
                  {guardados.has(m.id) ? "Guardado en el partido ✓" : "Guardar en el partido"}
                </button>
              )}
              {m.respuesta?.sugerencias && (
                <div className="flex flex-wrap gap-1.5">
                  {m.respuesta.sugerencias.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => preguntar(s)}
                      className="rounded-full bg-white/8 px-3 py-1.5 text-[13px] text-white/80 hover:bg-white/14"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ),
        )}
        <div ref={finRef} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {sugerencias.slice(0, mensajes.length ? 4 : sugerencias.length).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => preguntar(s)}
            className="rounded-full bg-white/6 px-3 py-1.5 text-[13px] text-white/75 hover:bg-white/12"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        className="sticky bottom-2 flex gap-2 rounded-2xl bg-slate-900/95 p-2 shadow-2xl ring-1 ring-white/10 backdrop-blur"
        onSubmit={(e) => {
          e.preventDefault();
          preguntar(entrada);
        }}
      >
        <input
          value={entrada}
          onChange={(e) => setEntrada(e.target.value)}
          placeholder={
            escuchando ? "Escuchando… pulsa el micro para terminar" : "Pregunta al analista…"
          }
          aria-label="Pregunta al analista"
          className="min-h-11 min-w-0 flex-1 rounded-xl bg-white/10 px-3 text-[16px] text-white placeholder:text-white/40 focus:outline-2 focus:outline-amber-400"
        />
        {hayVoz && (
          <button
            type="button"
            onClick={dictar}
            aria-label={escuchando ? "Parar dictado" : "Preguntar con la voz"}
            aria-pressed={escuchando}
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
              escuchando ? "animate-pulse bg-red-500" : "bg-white/10 hover:bg-white/15"
            }`}
          >
            <IconoMicrofono />
          </button>
        )}
        <Boton type="submit" variante="principal" disabled={!entrada.trim()}>
          Preguntar
        </Boton>
      </form>
    </div>
  );
}
