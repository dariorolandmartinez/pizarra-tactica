"use client";

import { useState } from "react";
import { Boton } from "./Boton";
import { Modal } from "./Modal";
import { claseEntrada } from "./partidos/comun";

/** Ventana para cambiar un nombre (renombrar un partido, un clip…). */
export function DialogoNombre({
  titulo,
  etiqueta,
  inicial,
  alCerrar,
  alGuardar,
}: {
  titulo: string;
  etiqueta: string;
  inicial: string;
  alCerrar: () => void;
  alGuardar: (nombre: string) => void | Promise<void>;
}) {
  const [texto, setTexto] = useState(inicial);
  return (
    <Modal titulo={titulo} alCerrar={alCerrar}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const t = texto.trim();
          if (t) void alGuardar(t);
        }}
      >
        <label className="flex flex-col gap-1 text-[14px] text-white/70">
          {etiqueta}
          <input
            autoFocus
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className={claseEntrada}
          />
        </label>
        <div className="flex justify-end gap-2">
          <Boton type="button" variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="principal">
            Guardar
          </Boton>
        </div>
      </form>
    </Modal>
  );
}
