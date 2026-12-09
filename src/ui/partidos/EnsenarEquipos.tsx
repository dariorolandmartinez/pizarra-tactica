"use client";

import { useEffect, useState } from "react";
import type { EquipoVisto } from "@/core/vision/equipos";
import type { VisionParte } from "@/core/vision/interpretar";
import { Boton } from "../Boton";
import { Modal } from "../Modal";

const PINCELES: readonly { equipo: EquipoVisto; texto: string }[] = [
  { equipo: "nosotros", texto: "Mi equipo" },
  { equipo: "rival", texto: "Rival" },
  { equipo: "portero", texto: "Mi portero" },
  { equipo: "otro", texto: "Otro (árbitro, público…)" },
];

/**
 * «Enséñale a la IA quién es quién»: recortes de jugadores del vídeo; Darío elige «Mi equipo»,
 * «Rival», «Mi portero» u «Otro» y toca los jugadores. Con 2 o más de cada equipo, la IA usa
 * esos ejemplos en vez de adivinar por los colores.
 */
export function EnsenarEquipos({
  visiones,
  inicial,
  colores,
  alGuardar,
  alCerrar,
}: {
  visiones: readonly VisionParte[];
  inicial: Readonly<Record<string, EquipoVisto>>;
  colores: Readonly<Record<EquipoVisto, string>>;
  alGuardar: (ensenanza: Record<string, EquipoVisto>) => void;
  alCerrar: () => void;
}) {
  const [marcas, setMarcas] = useState<Record<string, EquipoVisto>>({ ...inicial });
  const [pincel, setPincel] = useState<EquipoVisto>("nosotros");
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  const recortes = visiones.flatMap((v) => v.recortes);

  useEffect(() => {
    const m = new Map(
      visiones.flatMap((v) =>
        v.recortes.map((r) => [r.id, URL.createObjectURL(r.imagen)] as const),
      ),
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrls(m);
    return () => m.forEach((u) => URL.revokeObjectURL(u));
  }, [visiones]);

  const cuenta = (e: EquipoVisto) => Object.values(marcas).filter((x) => x === e).length;
  const listo = cuenta("nosotros") >= 2 && cuenta("rival") >= 2;
  const tocar = (id: string) =>
    setMarcas((m) => {
      const nuevo = { ...m };
      if (nuevo[id] === pincel) delete nuevo[id];
      else nuevo[id] = pincel;
      return nuevo;
    });

  return (
    <Modal titulo="Enséñale a la IA quién es quién" alCerrar={alCerrar}>
      <div className="flex flex-col gap-3" data-testid="ensenar-equipos">
        <p className="text-[14px] text-white/75">
          Elige abajo y toca 3 o 4 jugadores de cada equipo (y a tu portero si sale). La IA aprende
          de lo que le enseñas y lo recuerda para la próxima vez con estas camisetas.
        </p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Qué estás marcando">
          {PINCELES.map((p) => (
            <button
              key={p.equipo}
              type="button"
              role="radio"
              aria-checked={pincel === p.equipo}
              onClick={() => setPincel(p.equipo)}
              className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-[14px] ${
                pincel === p.equipo ? "bg-amber-400 font-semibold text-slate-950" : "bg-white/8"
              }`}
            >
              <span
                className="h-4 w-4 rounded-full ring-1 ring-white/40"
                style={{ background: colores[p.equipo] }}
              />
              {p.texto} ({cuenta(p.equipo)})
            </button>
          ))}
        </div>
        {recortes.length === 0 ? (
          <p className="text-[14px] text-white/60">
            No hay recortes de jugadores: vuelve a analizar el vídeo.
          </p>
        ) : (
          <div className="grid max-h-[50vh] grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5 overflow-y-auto pr-1">
            {recortes.map((r) => {
              const marca = marcas[r.id];
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => tocar(r.id)}
                  aria-label={`Jugador ${r.id}${marca ? `: ${PINCELES.find((p) => p.equipo === marca)?.texto}` : ""}`}
                  aria-pressed={!!marca}
                  data-testid="recorte-jugador"
                  className="relative overflow-hidden rounded-lg bg-black"
                  style={{
                    outline: marca ? `3px solid ${colores[marca]}` : undefined,
                    outlineOffset: -3,
                  }}
                >
                  {urls.get(r.id) && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={urls.get(r.id)}
                      alt=""
                      className="h-24 w-full object-contain"
                      draggable={false}
                    />
                  )}
                  {marca && (
                    <span className="absolute right-0 bottom-0 left-0 bg-black/70 px-1 text-center text-[10px] leading-4">
                      {PINCELES.find((p) => p.equipo === marca)?.texto.split(" (")[0]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!listo && (
            <span className="mr-auto text-[13px] text-white/55">
              Faltan: {Math.max(0, 2 - cuenta("nosotros"))} de tu equipo y{" "}
              {Math.max(0, 2 - cuenta("rival"))} del rival.
            </span>
          )}
          <Boton variante="fantasma" onClick={alCerrar}>
            Ahora no
          </Boton>
          <Boton variante="principal" disabled={!listo} onClick={() => alGuardar(marcas)}>
            Listo, aprende
          </Boton>
        </div>
      </div>
    </Modal>
  );
}
