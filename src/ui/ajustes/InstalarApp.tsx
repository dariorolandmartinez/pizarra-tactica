"use client";

import { useEffect, useState } from "react";
import { esIOS } from "@/core/pwa/plataforma";
import { estaInstalada, instalarApp, useAppInstalable } from "@/pwa/app";
import { Boton } from "../Boton";

/** Ajustes → «Instalar la app»: botón de Chrome, pasos en iPhone y si ya abre sin conexión. */
export function InstalarApp() {
  const instalable = useAppInstalable((s) => s.instalable);
  const lista = useAppInstalable((s) => s.sinConexionLista);
  const [datos, setDatos] = useState<{ instalada: boolean; ios: boolean } | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDatos({
      instalada: estaInstalada(),
      ios: esIOS({
        userAgent: navigator.userAgent,
        plataforma: navigator.platform,
        toques: navigator.maxTouchPoints ?? 0,
      }),
    });
  }, []);
  if (!datos) return null;
  return (
    <section
      className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-white/8"
      data-testid="instalar-app"
    >
      <h2 className="text-[16px] font-semibold">Instalar la app</h2>
      <p className="text-[14px] text-white/70">
        Instalada, se abre a pantalla completa desde su icono y funciona sin internet (después de
        abrirla una vez con conexión). Lo que necesita internet: la cuenta de Google, el dictado por
        voz y la primera vez que analizas un vídeo con IA.
      </p>
      <p className="text-[13px] text-emerald-300" data-testid="estado-sin-conexion">
        {lista
          ? "Lista para usar sin conexión en este dispositivo."
          : "Preparando el uso sin conexión… (déjala abierta un momento con internet)."}
      </p>
      {datos.instalada ? (
        <p className="text-[14px] text-white/80">Ya la tienes instalada en este dispositivo.</p>
      ) : instalable ? (
        <div>
          <Boton variante="principal" onClick={() => void instalarApp()}>
            Instalar la app
          </Boton>
        </div>
      ) : datos.ios ? (
        <div className="flex flex-col gap-2 text-[14px] text-white/80">
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            <li>Ábrela en Safari.</li>
            <li>Pulsa el botón Compartir (el cuadrado con la flecha hacia arriba).</li>
            <li>Elige «Añadir a pantalla de inicio».</li>
          </ol>
          <p className="rounded-xl bg-amber-400/10 p-2 text-[13px] text-amber-100 ring-1 ring-amber-300/25">
            Importante: en iPhone y iPad la app instalada guarda sus datos aparte de Safari y no ve
            lo que tienes aquí. Antes de instalarla, pulsa abajo «Guardar copia en archivo» y, ya en
            la app instalada, Ajustes → «Cargar copia».
          </p>
        </div>
      ) : (
        <p className="text-[14px] text-white/80">
          En Chrome o Edge: menú ⋮ → «Instalar Suite táctica» (en Android, «Añadir a pantalla de
          inicio» o «Instalar aplicación»).
        </p>
      )}
    </section>
  );
}
