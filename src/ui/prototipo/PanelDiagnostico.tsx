"use client";

import { useState } from "react";
import { describirArrastre, describirExportacion, textoInforme } from "@/diagnostico/informe";
import { resumirAdmitidas } from "@/export/configuracion";
import { useDiagnostico } from "@/store/diagnostico";
import { Boton } from "../Boton";

function Fila({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-2 py-1">
      <dt className="text-white/55">{etiqueta}</dt>
      <dd className="break-words text-white">{children}</dd>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-white/10 pt-2.5 first:border-t-0 first:pt-0">
      <h3 className="mb-1 text-[13px] font-semibold text-amber-300">{titulo}</h3>
      <dl>{children}</dl>
    </section>
  );
}

/** Indicador compacto de FPS, siempre visible aunque el panel esté cerrado. */
export function IndicadorFps() {
  const fpsAhora = useDiagnostico((s) => s.fpsAhora);
  const ultimo = useDiagnostico((s) => s.ultimoArrastre);
  const valor = fpsAhora ?? ultimo?.media ?? null;
  const color =
    valor === null
      ? "text-white/60"
      : valor >= 55
        ? "text-emerald-300"
        : valor >= 40
          ? "text-amber-300"
          : "text-red-300";
  return (
    <div
      data-testid="indicador-fps"
      className="pointer-events-none rounded-full bg-slate-950/80 px-3 py-1.5 text-[13px] font-semibold tabular-nums text-white ring-1 ring-white/10"
    >
      <span className="text-white/60">
        {fpsAhora !== null ? "Arrastre ahora " : "Último arrastre "}
      </span>
      <span className={color}>{valor === null ? "—" : `${valor.toFixed(1)} fps`}</span>
    </div>
  );
}

export function PanelDiagnostico({ pantalla }: { pantalla: string }) {
  const d = useDiagnostico();
  const [copiado, setCopiado] = useState<"no" | "si" | "error">("no");
  const admitidas = d.pruebasH264?.filter((p) => p.soportado) ?? null;
  const resumenH264 = d.pruebasH264 ? resumirAdmitidas(d.pruebasH264) : null;

  const copiar = async () => {
    const texto = textoInforme({
      navegador: d.navegador,
      pantalla,
      ultimoPuntero: d.ultimoPuntero,
      lapizDetectado: d.lapizDetectado,
      ultimoArrastre: d.ultimoArrastre,
      webcodecs: d.webcodecs,
      mediaRecorder: d.mediaRecorder,
      h264Admitidas: admitidas && resumenH264 ? (admitidas.length ? resumenH264 : []) : null,
      tiposMediaRecorder: d.tiposMediaRecorder,
      exportaciones: d.exportaciones,
    });
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado("si");
    } catch {
      setCopiado("error");
    }
    setTimeout(() => setCopiado("no"), 2000);
  };

  const ultimaExportacion = d.exportaciones.at(-1);

  return (
    <aside
      data-testid="panel-diagnostico"
      aria-label="Diagnóstico"
      className="pointer-events-auto flex max-h-full w-[min(390px,calc(100vw-16px))] touch-pan-y flex-col gap-2.5 overflow-y-auto overscroll-contain rounded-2xl bg-slate-950/90 p-4 text-[13px] leading-snug text-white shadow-2xl ring-1 ring-white/10 backdrop-blur select-text"
    >
      <h2 className="text-[15px] font-semibold">Diagnóstico · Fase 0</h2>

      <Seccion titulo="Dispositivo">
        <Fila etiqueta="Navegador">
          {d.navegador ? `${d.navegador.nombre} ${d.navegador.version}` : "…"}
        </Fila>
        <Fila etiqueta="Sistema">
          {d.navegador?.sistema ?? "…"}
          {d.navegador?.modelo ? ` · ${d.navegador.modelo}` : ""}
        </Fila>
        <Fila etiqueta="Pantalla">{pantalla}</Fila>
        <Fila etiqueta="Último puntero">
          {d.ultimoPuntero ?? "—"} · lápiz: {d.lapizDetectado ? "detectado" : "no detectado"}
        </Fila>
      </Seccion>

      <Seccion titulo="Arrastre">
        <Fila etiqueta="FPS ahora">
          <span data-testid="fps-ahora">{d.fpsAhora !== null ? d.fpsAhora.toFixed(1) : "—"}</span>
        </Fila>
        <Fila etiqueta="Último arrastre">
          <span data-testid="fps-ultimo">
            {d.ultimoArrastre
              ? describirArrastre(d.ultimoArrastre)
              : "Arrastra una ficha para medir"}
          </span>
        </Fila>
      </Seccion>

      <Seccion titulo="Vídeo">
        <Fila etiqueta="WebCodecs">
          <span data-testid="hay-webcodecs">{d.webcodecs ? "sí" : "no"}</span>
        </Fila>
        <Fila etiqueta="H.264 admitido">
          {admitidas === null ? (
            "comprobando…"
          ) : admitidas.length === 0 ? (
            "ninguna configuración"
          ) : (
            <ul className="space-y-0.5" data-testid="resumen-h264">
              {resumenH264?.map((linea) => (
                <li key={linea}>{linea}</li>
              ))}
            </ul>
          )}
        </Fila>
        <Fila etiqueta="MediaRecorder">
          {d.mediaRecorder
            ? d.tiposMediaRecorder
                .filter((t) => t.soportado)
                .map((t) => t.tipo)
                .join(", ") || "sin tipos admitidos"
            : "no disponible"}
        </Fila>
        <Fila etiqueta="Última exportación">
          <span data-testid="ultima-exportacion">
            {ultimaExportacion ? describirExportacion(ultimaExportacion) : "—"}
          </span>
          {ultimaExportacion?.avisos.map((a) => (
            <span key={a} className="mt-1 block text-amber-200/90">
              · {a}
            </span>
          ))}
        </Fila>
      </Seccion>

      <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
        <Boton onClick={copiar} data-testid="copiar-diagnostico">
          {copiado === "si"
            ? "Copiado ✓"
            : copiado === "error"
              ? "No se pudo copiar"
              : "Copiar diagnóstico"}
        </Boton>
        <Boton
          variante={d.forzarPlanB ? "principal" : "fantasma"}
          onClick={d.alternarPlanB}
          aria-pressed={d.forzarPlanB}
          title="Usa MediaRecorder aunque haya WebCodecs, para probar el plan B"
        >
          {d.forzarPlanB ? "Plan B forzado ✓" : "Forzar plan B"}
        </Boton>
      </div>
    </aside>
  );
}
