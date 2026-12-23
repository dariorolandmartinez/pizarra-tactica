import type { ReactNode } from "react";
import type { Pizarra } from "@/core/model/pizarra";
import { fechaLarga } from "@/core/sesiones/pdfSesion";
import {
  minutosTotales,
  textoMinutos,
  type EjercicioSesion,
  type Sesion,
} from "@/core/sesiones/sesion";
import type { Pantalla } from "./Presentacion";

const tituloGrande = "text-[clamp(30px,6vw,60px)] leading-[1.05] font-bold tracking-tight";
const textoGrande = "text-[clamp(18px,2.8vw,28px)] leading-snug whitespace-pre-line";

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-[clamp(13px,1.6vw,16px)] font-semibold tracking-wide text-amber-200 uppercase">
        {titulo}
      </p>
      <p className={`${textoGrande} mt-1`}>{children}</p>
    </div>
  );
}

function Portada({ s, docs }: { s: Sesion; docs: readonly (Pizarra | null)[] }) {
  const datos = [
    fechaLarga(s.fecha),
    s.equipo.trim(),
    s.jugadores ? `${s.jugadores} jugadores` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div data-testid="portada-sesion">
      <p className="text-[clamp(13px,1.6vw,16px)] font-semibold tracking-wide text-amber-200 uppercase">
        Sesión de entrenamiento
      </p>
      <h1 className={`${tituloGrande} mt-2`}>{s.titulo}</h1>
      <p className="mt-3 text-[clamp(15px,2.2vw,22px)] text-white/70 first-letter:uppercase">
        {datos}
      </p>
      {s.objetivo.trim() && (
        <div className="mt-8">
          <Bloque titulo="Objetivo">{s.objetivo}</Bloque>
        </div>
      )}
      <ol className="mt-8 flex flex-col">
        {s.ejercicios.map((e, i) => (
          <li
            key={`${e.ejercicioId}-${i}`}
            className="flex items-baseline justify-between gap-4 border-b border-white/10 py-2.5 text-[clamp(16px,2.4vw,24px)]"
          >
            <span className="min-w-0">
              <span className="text-white/45">{i + 1}.</span>{" "}
              {docs[i]?.nombre ?? "(ejercicio borrado)"}
            </span>
            <span className="shrink-0 font-semibold text-amber-200 tabular-nums">
              {e.minutos} min
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-right text-[clamp(15px,2.2vw,22px)] text-white/70">
        Total: <span className="font-semibold text-white">{textoMinutos(minutosTotales(s))}</span>
      </p>
    </div>
  );
}

function Ficha({
  e,
  doc,
  numero,
  total,
}: {
  e: EjercicioSesion;
  doc: Pizarra | null;
  numero: number;
  total: number;
}) {
  return (
    <div data-testid="ficha-ejercicio">
      <p className="text-[clamp(14px,1.8vw,18px)] font-semibold text-amber-200">
        Ejercicio {numero} de {total} · {e.minutos} min
      </p>
      <h1 className={`${tituloGrande} mt-2`}>{doc?.nombre ?? "(ejercicio borrado)"}</h1>
      {doc?.descripcion.trim() && (
        <p className="mt-4 text-[clamp(16px,2.4vw,24px)] leading-snug whitespace-pre-line text-white/75">
          {doc.descripcion}
        </p>
      )}
      <div className="mt-8 flex flex-col gap-6">
        {e.material.trim() && <Bloque titulo="Material">{e.material}</Bloque>}
        {e.reglas.trim() && <Bloque titulo="Reglas">{e.reglas}</Bloque>}
        {e.consignas.trim() && <Bloque titulo="Consignas">{e.consignas}</Bloque>}
      </div>
    </div>
  );
}

/**
 * Pantallas para presentar una sesión: portada y, por cada ejercicio, su ficha (minutos,
 * material, reglas, consignas) y su campo paso a paso. Un ejercicio borrado de la pizarra
 * sale solo con su ficha.
 */
export function pantallasDeSesion(s: Sesion, docs: readonly (Pizarra | null)[]): Pantalla[] {
  const n = s.ejercicios.length;
  const pantallas: Pantalla[] = [
    {
      tipo: "texto",
      titulo: s.titulo,
      etiqueta: "Portada",
      contenido: <Portada s={s} docs={docs} />,
    },
  ];
  s.ejercicios.forEach((e, i) => {
    const doc = docs[i] ?? null;
    const etiqueta = `Ejercicio ${i + 1} de ${n}`;
    const nombre = doc?.nombre ?? "(ejercicio borrado)";
    pantallas.push({
      tipo: "texto",
      titulo: nombre,
      etiqueta,
      contenido: <Ficha e={e} doc={doc} numero={i + 1} total={n} />,
    });
    if (doc) pantallas.push({ tipo: "campo", doc, titulo: nombre, etiqueta });
  });
  return pantallas;
}
