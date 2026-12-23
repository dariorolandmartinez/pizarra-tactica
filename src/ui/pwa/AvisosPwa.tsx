"use client";

import { useEffect, useState } from "react";
import { avisoIOS, type AvisoIOS } from "@/core/pwa/plataforma";
import { actualizarApp, estaInstalada, iniciarAppInstalable, useAppInstalable } from "@/pwa/app";
import { guardarTodoYa } from "@/storage/autoguardado";
import { hayDatosGuardados } from "@/storage/db";
import { navegar } from "../rutas";

const CLAVE_IOS = "aviso-ios-visto";

const TEXTOS_IOS: Record<Exclude<AvisoIOS, null>, string> = {
  "copia-antes-de-instalar":
    "¿Vas a instalarla en la pantalla de inicio? En iPhone y iPad la app instalada no ve lo que tienes guardado aquí. Antes, guarda una copia en Ajustes → Copia en archivo, y después cárgala en la app instalada.",
  "cargar-copia":
    "Esta app instalada empieza vacía: en iPhone y iPad no ve lo guardado en Safari. Si tenías cosas allí, abre la web en Safari → Ajustes → «Guardar copia en archivo», y aquí Ajustes → «Cargar copia».",
};

/** Avisos de la app instalable: versión nueva (con «Actualizar») y lo del iPhone. */
export function AvisosPwa() {
  const nueva = useAppInstalable((s) => s.nueva);
  const [luego, setLuego] = useState<ServiceWorker | null>(null);
  const [ios, setIos] = useState<AvisoIOS>(null);
  const [actualizando, setActualizando] = useState(false);

  useEffect(() => {
    iniciarAppInstalable();
    if (localStorage.getItem(CLAVE_IOS)) return;
    void hayDatosGuardados()
      .catch(() => false)
      .then((datos) =>
        setIos(
          avisoIOS(
            {
              userAgent: navigator.userAgent,
              plataforma: navigator.platform,
              toques: navigator.maxTouchPoints ?? 0,
              instalada: estaInstalada(),
            },
            datos,
          ),
        ),
      );
  }, []);

  const verNueva = nueva && nueva !== luego;
  if (!verNueva && !ios) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-2 z-[60] flex flex-col items-center gap-2 px-2">
      {verNueva && (
        <div
          role="status"
          data-testid="aviso-version-nueva"
          className="pointer-events-auto flex max-w-md items-center gap-1.5 rounded-xl bg-slate-900/95 py-1.5 pr-1.5 pl-3 text-[14px] text-white shadow-2xl ring-1 ring-white/15"
        >
          <span className="mr-auto">Hay una versión nueva.</span>
          <button
            type="button"
            disabled={actualizando}
            onClick={() => {
              setActualizando(true);
              void actualizarApp(guardarTodoYa);
            }}
            className="min-h-9 rounded-lg bg-amber-400 px-2.5 text-[13px] font-semibold text-white disabled:opacity-60"
          >
            {actualizando ? "Actualizando…" : "Actualizar"}
          </button>
          <button
            type="button"
            onClick={() => setLuego(nueva)}
            className="min-h-9 rounded-lg px-2.5 text-[13px] text-white/70 hover:bg-white/10"
          >
            Luego
          </button>
        </div>
      )}
      {ios && (
        <div
          role="status"
          data-testid="aviso-ios"
          className="pointer-events-auto flex max-w-md flex-col gap-2 rounded-xl bg-slate-900/95 px-3 py-2 text-[14px] text-white shadow-2xl ring-1 ring-white/15"
        >
          <p>{TEXTOS_IOS[ios]}</p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                localStorage.setItem(CLAVE_IOS, "1");
                setIos(null);
                navegar({ vista: "modulo", modulo: "ajustes" });
              }}
              className="min-h-10 rounded-lg bg-amber-400 px-3 font-semibold text-white"
            >
              Ir a Ajustes
            </button>
            <button
              type="button"
              onClick={() => {
                localStorage.setItem(CLAVE_IOS, "1");
                setIos(null);
              }}
              className="min-h-10 rounded-lg px-3 text-white/70 hover:bg-white/10"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
