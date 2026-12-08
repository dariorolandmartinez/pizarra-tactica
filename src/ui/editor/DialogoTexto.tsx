"use client";

import { useState } from "react";
import { Boton } from "../Boton";
import { Modal } from "../Modal";

export function DialogoTexto({
  inicial,
  titulo,
  alAceptar,
  alCerrar,
}: {
  inicial: string;
  titulo: string;
  alAceptar: (texto: string) => void;
  alCerrar: () => void;
}) {
  const [texto, setTexto] = useState(inicial);
  const aceptar = () => {
    const limpio = texto.trim();
    if (limpio) alAceptar(limpio);
    alCerrar();
  };
  return (
    <Modal titulo={titulo} alCerrar={alCerrar}>
      <textarea
        autoFocus
        value={texto}
        maxLength={200}
        rows={3}
        placeholder="Escribe aquí (Intro para aceptar, Mayús+Intro para otra línea)"
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            aceptar();
          }
        }}
        className="w-full resize-none rounded-xl bg-white/10 p-3 text-[16px] text-white outline-none select-text placeholder:text-white/40 focus:ring-2 focus:ring-amber-400"
      />
      <div className="flex justify-end gap-2">
        <Boton variante="fantasma" onClick={alCerrar}>
          Cancelar
        </Boton>
        <Boton variante="principal" onClick={aceptar}>
          Aceptar
        </Boton>
      </div>
    </Modal>
  );
}
