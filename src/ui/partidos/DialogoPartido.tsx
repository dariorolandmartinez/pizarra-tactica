"use client";

import { useState } from "react";
import {
  convocatoriaDe,
  leerDorsales,
  type Convocado,
  type Partido,
} from "@/core/partidos/partido";
import { Boton } from "../Boton";
import { Modal } from "../Modal";
import { Campo, SelectorColor, Segmentos, aFechaInput, claseEntrada, deFechaInput } from "./comun";

export type DatosPartido = Pick<
  Partido,
  "rival" | "fecha" | "campo" | "colorPropio" | "colorRival" | "convocatoria"
>;

/** Ficha del partido: rival, fecha, campo, colores y convocatoria (crear o editar). */
export function DialogoPartido({
  titulo,
  inicial,
  textoAceptar,
  alCerrar,
  alAceptar,
  alBorrar,
}: {
  titulo: string;
  inicial: DatosPartido;
  textoAceptar: string;
  alCerrar: () => void;
  alAceptar: (d: DatosPartido) => void;
  /** Si se pasa, aparece «Borrar partido». */
  alBorrar?: () => void;
}) {
  const [rival, setRival] = useState(inicial.rival);
  const [fecha, setFecha] = useState(aFechaInput(inicial.fecha));
  const [campo, setCampo] = useState(inicial.campo);
  const [colorPropio, setColorPropio] = useState(inicial.colorPropio);
  const [colorRival, setColorRival] = useState(inicial.colorRival);
  const lista = (titular: boolean) =>
    inicial.convocatoria
      .filter((c) => c.titular === titular)
      .map((c) => c.dorsal)
      .join(" ");
  const [titulares, setTitulares] = useState(lista(true));
  const [suplentes, setSuplentes] = useState(lista(false));
  const [nombres, setNombres] = useState<Map<number, string>>(
    () => new Map(inicial.convocatoria.map((c) => [c.dorsal, c.nombre])),
  );
  const convocatoria: Convocado[] = convocatoriaDe(
    leerDorsales(titulares),
    leerDorsales(suplentes),
    nombres,
  );

  return (
    <Modal titulo={titulo} alCerrar={alCerrar}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!rival.trim()) return;
          alAceptar({
            rival: rival.trim(),
            fecha: deFechaInput(fecha),
            campo,
            colorPropio,
            colorRival,
            convocatoria,
          });
        }}
      >
        <Campo etiqueta="Rival">
          <input
            value={rival}
            onChange={(e) => setRival(e.target.value)}
            placeholder="Ej.: Maracena"
            autoFocus
            className={claseEntrada}
          />
        </Campo>
        <div className="flex flex-wrap gap-3">
          <Campo etiqueta="Fecha">
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className={claseEntrada}
            />
          </Campo>
          <div className="flex flex-1 flex-col gap-1.5 text-[14px] text-white/75">
            Campo
            <Segmentos
              etiqueta="Campo"
              valor={campo}
              alCambiar={setCampo}
              opciones={[
                { valor: "f7", texto: "Fútbol 7" },
                { valor: "f11", texto: "Fútbol 11" },
              ]}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5 text-[14px] text-white/75">
          Color de mi equipo
          <SelectorColor
            etiqueta="Color de mi equipo"
            valor={colorPropio}
            alCambiar={setColorPropio}
          />
        </div>
        <div className="flex flex-col gap-1.5 text-[14px] text-white/75">
          Color del rival
          <SelectorColor etiqueta="Color del rival" valor={colorRival} alCambiar={setColorRival} />
        </div>
        <Campo etiqueta={campo === "f7" ? "7 inicial (dorsales)" : "11 inicial (dorsales)"}>
          <input
            value={titulares}
            onChange={(e) => setTitulares(e.target.value)}
            placeholder="Ej.: 1 4 5 8 10 11 9"
            inputMode="numeric"
            className={claseEntrada}
          />
        </Campo>
        <Campo etiqueta="Suplentes (dorsales)">
          <input
            value={suplentes}
            onChange={(e) => setSuplentes(e.target.value)}
            placeholder="Ej.: 2 3 6 7"
            inputMode="numeric"
            className={claseEntrada}
          />
        </Campo>
        {convocatoria.length > 0 && (
          <details className="rounded-2xl bg-white/5 p-3">
            <summary className="cursor-pointer text-[14px] font-semibold text-white/75">
              Nombres (opcional)
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {convocatoria.map((c) => (
                <label key={c.dorsal} className="flex items-center gap-2 text-[14px]">
                  <span className="w-9 text-right font-semibold tabular-nums">#{c.dorsal}</span>
                  <input
                    value={nombres.get(c.dorsal) ?? ""}
                    onChange={(e) => setNombres((m) => new Map(m).set(c.dorsal, e.target.value))}
                    aria-label={`Nombre del dorsal ${c.dorsal}`}
                    className={`${claseEntrada} min-w-0 flex-1`}
                  />
                </label>
              ))}
            </div>
          </details>
        )}
        <div className="flex justify-end gap-2">
          {alBorrar && (
            <Boton variante="fantasma" className="mr-auto text-red-200" onClick={alBorrar}>
              Borrar partido
            </Boton>
          )}
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="principal" disabled={!rival.trim()}>
            {textoAceptar}
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
