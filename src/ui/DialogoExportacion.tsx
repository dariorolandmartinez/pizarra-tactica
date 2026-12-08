"use client";

import { useState } from "react";
import { formatearBytes, formatearSegundos } from "@/diagnostico/informe";
import { compartir, descargar, puedeCompartir } from "@/export/guardar";
import { useExportacion } from "@/store/exportacion";
import { Boton } from "./Boton";

function Tarjeta({ children, titulo }: { children: React.ReactNode; titulo: string }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4"
    >
      <div className="flex max-h-full w-[min(560px,100%)] flex-col gap-4 overflow-y-auto rounded-3xl bg-slate-900 p-5 text-white shadow-2xl ring-1 ring-white/10">
        <h2 className="text-lg font-semibold">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

function VistaPrevia({ url }: { url: string }) {
  return (
    <video
      data-testid="vista-previa"
      src={url}
      controls
      muted
      playsInline
      loop
      className="max-h-[40vh] w-full rounded-xl bg-black"
    />
  );
}

export function DialogoExportacion() {
  const fase = useExportacion((s) => s.fase);
  const cancelar = useExportacion((s) => s.cancelar);
  const cerrar = useExportacion((s) => s.cerrar);
  const [mensajeCompartir, setMensajeCompartir] = useState<string | null>(null);

  if (fase.tipo === "inactiva") return null;

  if (fase.tipo === "exportando") {
    const pct = Math.round(fase.progreso * 100);
    return (
      <Tarjeta titulo="Exportando vídeo…">
        <p className="text-sm text-white/70">
          Renderizando {fase.duracionS.toFixed(1).replace(".", ",")} s de animación fotograma a
          fotograma. No cierres ni cambies de pestaña.
        </p>
        <div
          className="h-3 overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className="h-full rounded-full bg-amber-400 transition-[width]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-2xl font-semibold tabular-nums" data-testid="progreso-exportacion">
            {pct} %
          </span>
          <Boton onClick={cancelar}>Cancelar</Boton>
        </div>
      </Tarjeta>
    );
  }

  if (fase.tipo === "error") {
    return (
      <Tarjeta titulo="No se pudo exportar">
        <p className="text-sm break-words text-red-200" data-testid="error-exportacion">
          {fase.mensaje}
        </p>
        <div className="flex justify-end">
          <Boton onClick={cerrar}>Cerrar</Boton>
        </div>
      </Tarjeta>
    );
  }

  const { resultado, archivo } = fase;
  const sePuedeCompartir = puedeCompartir(archivo);

  const alCompartir = async () => {
    try {
      const r = await compartir(archivo);
      setMensajeCompartir(r === "compartido" ? "Compartido." : null);
    } catch (e) {
      setMensajeCompartir(`No se pudo compartir: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <Tarjeta titulo="Vídeo listo">
      <VistaPrevia url={fase.url} />
      <dl
        className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm"
        data-testid="resultado-exportacion"
      >
        <dt className="text-white/55">Archivo</dt>
        <dd className="break-all">{archivo.name}</dd>
        <dt className="text-white/55">Método</dt>
        <dd>{resultado.metodo}</dd>
        <dt className="text-white/55">Configuración</dt>
        <dd>{resultado.descripcionConfig}</dd>
        <dt className="text-white/55">Tiempo</dt>
        <dd>{formatearSegundos(resultado.tiempoMs)}</dd>
        <dt className="text-white/55">Tamaño</dt>
        <dd>{formatearBytes(resultado.blob.size)}</dd>
      </dl>
      {resultado.avisos.length > 0 && (
        <ul className="space-y-1 text-sm text-amber-200/90">
          {resultado.avisos.map((a) => (
            <li key={a}>· {a}</li>
          ))}
        </ul>
      )}
      <p className="text-sm text-white/70">
        La descarga ha empezado sola: búscalo en <strong>Descargas</strong> (en el móvil y la tablet
        también aparece en la Galería).{" "}
        {sePuedeCompartir
          ? "Con «Compartir» puedes enviarlo a WhatsApp o guardarlo en otra app."
          : ""}
      </p>
      {mensajeCompartir && <p className="text-sm text-emerald-200">{mensajeCompartir}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {sePuedeCompartir && (
          <Boton variante="principal" onClick={alCompartir}>
            Compartir
          </Boton>
        )}
        <Boton onClick={() => descargar(archivo, archivo.name)}>Descargar otra vez</Boton>
        <Boton
          variante="fantasma"
          onClick={() => {
            setMensajeCompartir(null);
            cerrar();
          }}
        >
          Cerrar
        </Boton>
      </div>
    </Tarjeta>
  );
}
