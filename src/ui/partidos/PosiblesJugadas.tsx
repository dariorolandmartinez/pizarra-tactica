"use client";

import { useEffect, useMemo, useState } from "react";
import { crearEvento, minuto, type Evento, type TipoEvento } from "@/core/partidos/partido";
import type { Descartada } from "@/core/vision/entrenar";
import type { VisionParte } from "@/core/vision/interpretar";
import {
  entrenarTipo,
  GRUPO,
  proponer,
  TIPOS_POSIBLES,
  tipoPosibleDe,
  type DatosEntreno,
  type ModeloPosibles,
  type Posible,
} from "@/core/vision/posibles";
import { todosLosEventos } from "@/storage/partidos";
import {
  anotarDescartada,
  descartadasDe,
  guardarModeloPosibles,
  modeloPosibles,
  todasLasVisiones,
} from "@/storage/vision";
import { useMedia } from "@/store/media";
import { tramoDeParte, useVideosPartido } from "@/store/videosPartido";
import { Boton } from "../Boton";
import type { Partido } from "@/core/partidos/partido";

const RESPUESTAS: Record<Posible["tipo"], { texto: string; tipo: TipoEvento }[]> = {
  corner: [
    { texto: "Nuestro", tipo: "corner" },
    { texto: "Suyo", tipo: "cornerRival" },
  ],
  tiro: [
    { texto: "A puerta", tipo: "tiroPuerta" },
    { texto: "Fuera", tipo: "tiroFuera" },
    { texto: "Suyo a puerta", tipo: "parada" },
    { texto: "Suyo fuera", tipo: "tiroRivalFuera" },
  ],
  gol: [
    { texto: "Nuestro", tipo: "gol" },
    { texto: "Suyo", tipo: "golRival" },
  ],
};
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
const NOMBRE = { corner: "¿Córner?", tiro: "¿Tiro?", gol: "¿Gol?" } as const;

/**
 * «Posibles córners y tiros»: la IA propone momentos y Darío dice qué fueron (cuentan como si los
 * hubiera marcado) o «No es». Con sus marcas y sus respuestas se vuelve a entrenar.
 */
export function PosiblesJugadas({
  partido,
  visiones,
  eventos,
  alAnadir,
}: {
  partido: Partido;
  visiones: readonly VisionParte[];
  eventos: readonly Evento[];
  alAnadir: (e: Evento) => void;
}) {
  const [modelo, setModelo] = useState<ModeloPosibles | null>(null);
  const [descartadas, setDescartadas] = useState<Descartada[]>([]);
  const [estado, setEstado] = useState<string | null>(null);
  const abrir = useMedia((s) => s.abrir);
  const videos = useVideosPartido((s) => (s.partidoId === partido.id ? s.videos : null));

  useEffect(() => {
    let vivo = true;
    void Promise.all([modeloPosibles(), descartadasDe(partido.id)]).then(([m, d]) => {
      if (!vivo) return;
      setModelo(m);
      setDescartadas(d);
    });
    return () => {
      vivo = false;
    };
  }, [partido.id]);

  const posibles = useMemo(
    () =>
      modelo
        ? visiones.flatMap((v) => proponer(v.parte, v.fotogramas, modelo, eventos, descartadas))
        : [],
    [modelo, visiones, eventos, descartadas],
  );

  if (!modelo || visiones.length === 0) return null;

  const responder = (p: Posible, tipo: TipoEvento) => {
    alAnadir({ ...crearEvento(partido.id, p.parte, p.t, tipo), propuesta: true });
  };
  const noEs = (p: Posible) => {
    const d: Descartada = { parte: p.parte, t: p.t, tipo: GRUPO[p.tipo][0]! };
    setDescartadas((xs) => [...xs, d]);
    void anotarDescartada(partido.id, d);
  };
  const ver = (p: Posible) => {
    const v = videos?.[p.parte];
    if (!v) {
      setEstado(`Para verlo, elige arriba el vídeo de la ${p.parte}ª parte.`);
      return;
    }
    const r = tramoDeParte(v, Math.max(0, p.t - 8), p.t + 5, p.t);
    abrir(r.archivo, { inicio: r.inicio, fin: r.fin }, undefined, { reproducir: true });
  };

  /** Vuelve a entrenar con todo lo visto y marcado en este dispositivo. */
  const entrenar = async () => {
    setEstado("Entrenando con tus marcas…");
    await new Promise((r) => setTimeout(r, 30));
    const [todas, evs] = await Promise.all([todasLasVisiones(), todosLosEventos()]);
    const desc = new Map<string, Descartada[]>();
    for (const id of new Set(todas.map((v) => v.partidoId))) desc.set(id, await descartadasDe(id));
    const pesos = { ...modelo.pesos };
    const ejemplos = { ...modelo.ejemplos };
    const aqui = { corner: 0, tiro: 0, gol: 0 };
    for (const g of TIPOS_POSIBLES) {
      const datos: DatosEntreno[] = [];
      for (const v of todas) {
        const si = evs
          .filter((e) => e.partidoId === v.partidoId && e.parte === v.parte)
          .filter((e) => e.fuente !== "ia" && tipoPosibleDe(e.tipo) === g)
          .map((e) => e.t);
        // Solo las partes en que marcó alguno de este tipo (si no, no se sabe si los marcó).
        if (si.length === 0) continue;
        const no = (desc.get(v.partidoId) ?? [])
          .filter((d) => d.parte === v.parte && tipoPosibleDe(d.tipo) === g)
          .map((d) => d.t);
        datos.push({ fotogramas: v.fotogramas, si, no });
      }
      if (datos.length === 0) continue;
      const r = entrenarTipo(datos, modelo.pesos[g]);
      pesos[g] = { b: r.b, w: r.w };
      ejemplos[g] = r.ejemplos;
      aqui[g] = r.ejemplos;
    }
    const nuevo: ModeloPosibles = { version: 1, pesos, ejemplos };
    await guardarModeloPosibles(nuevo);
    setModelo(nuevo);
    setEstado(
      `Entrenada con lo que has marcado aquí: ${cuantos(aqui.corner, "córner", "córners")}, ${cuantos(aqui.tiro, "tiro", "tiros")} y ${cuantos(aqui.gol, "gol", "goles")} (más lo que aprendió de tu primer partido).`,
    );
  };

  return (
    <section
      className="flex flex-col gap-2 rounded-2xl bg-white/5 p-3"
      data-testid="posibles-jugadas"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="mr-auto text-[15px] font-semibold">
          Posibles córners y tiros <span className="text-white/50">(en pruebas)</span>
        </h4>
        <Boton variante="fantasma" onClick={() => void entrenar()}>
          Entrenar con tus marcas
        </Boton>
      </div>
      <p className="text-[13px] text-white/60">
        La IA no ve bien el balón, así que propone momentos por cómo están los jugadores. Dile qué
        fue (cuenta como si lo hubieras marcado) o «No es». Con tus respuestas y tus marcas aprende.
      </p>
      {estado && (
        <p role="status" className="text-[13px] text-emerald-300">
          {estado}
        </p>
      )}
      {posibles.length === 0 ? (
        <p className="text-[13px] text-white/50">No quedan momentos por revisar.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {posibles.map((p) => (
            <li
              key={`${p.parte}-${p.tipo}-${p.t}`}
              className="flex flex-wrap items-center gap-1.5 rounded-xl bg-black/20 px-2 py-1.5"
              data-testid="posible"
            >
              <span className="w-28 text-[14px] font-semibold">
                {p.parte}ª {minuto(p.t)} · {NOMBRE[p.tipo]}
              </span>
              <button
                type="button"
                onClick={() => ver(p)}
                className="min-h-9 rounded-lg px-2.5 text-[13px] font-semibold hover:bg-white/10"
              >
                Ver
              </button>
              {RESPUESTAS[p.tipo].map((r) => (
                <button
                  key={r.tipo}
                  type="button"
                  onClick={() => responder(p, r.tipo)}
                  className="min-h-9 rounded-lg bg-white/8 px-2.5 text-[13px] font-semibold hover:bg-white/15"
                >
                  {r.texto}
                </button>
              ))}
              <button
                type="button"
                onClick={() => noEs(p)}
                className="min-h-9 rounded-lg px-2.5 text-[13px] font-semibold text-red-200 hover:bg-white/10"
              >
                No es
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
