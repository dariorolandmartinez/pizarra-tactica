"use client";

import { create } from "zustand";

/**
 * La app instalable: registra el programa que la guarda en el dispositivo (para abrir sin
 * conexión), avisa cuando hay una versión nueva esperando y guarda la oferta de instalación del
 * navegador (Chrome en Android y PC) para el botón «Instalar» de Ajustes.
 */
interface EventoInstalar extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface EstadoApp {
  /** Hay una versión nueva descargada esperando a que se pulse «Actualizar». */
  nueva: ServiceWorker | null;
  /** El navegador ofrece instalarla (Chrome). */
  instalable: EventoInstalar | null;
  /** Lista para abrir sin conexión (todo guardado en el dispositivo). */
  sinConexionLista: boolean;
}

export const useAppInstalable = create<EstadoApp>(() => ({
  nueva: null,
  instalable: null,
  sinConexionLista: false,
}));

/** La app se ha abierto instalada (pantalla completa), no en una pestaña. */
export function estaInstalada(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

let actualizando = false;
let iniciado = false;

export function iniciarAppInstalable(): void {
  if (iniciado || typeof window === "undefined") return;
  iniciado = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    useAppInstalable.setState({ instalable: e as EventoInstalar });
  });
  window.addEventListener("appinstalled", () => useAppInstalable.setState({ instalable: null }));

  // En desarrollo no hay sw.js (se genera al compilar).
  if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  void navigator.serviceWorker
    .register(`${base}/sw.js`, { scope: `${base}/` })
    .then((reg) => {
      const vigilar = (w: ServiceWorker | null) => {
        if (!w) return;
        const revisar = () => {
          // Solo es «nueva» si ya había una versión funcionando; la primera vez se activa sola.
          if (w.state === "installed" && navigator.serviceWorker.controller) {
            useAppInstalable.setState({ nueva: w });
          }
        };
        revisar();
        w.addEventListener("statechange", revisar);
      };
      vigilar(reg.waiting);
      reg.addEventListener("updatefound", () => vigilar(reg.installing));
      // Buscar versiones nuevas al volver a la app y cada hora.
      const buscar = () => void reg.update().catch(() => undefined);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") buscar();
      });
      setInterval(buscar, 60 * 60 * 1000);
    })
    .catch(() => undefined);
  void navigator.serviceWorker.ready.then(() =>
    useAppInstalable.setState({ sinConexionLista: true }),
  );
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // Solo se recarga cuando lo ha pedido Darío con «Actualizar».
    if (actualizando) window.location.reload();
  });
}

/** Pasa a la versión nueva: guarda lo pendiente antes y recarga. */
export async function actualizarApp(guardarAntes: () => Promise<void>): Promise<void> {
  const w = useAppInstalable.getState().nueva;
  if (!w) return;
  await guardarAntes().catch(() => undefined);
  actualizando = true;
  w.postMessage({ tipo: "actualizar" });
}

/** Abre el diálogo de instalación del navegador (Chrome). */
export async function instalarApp(): Promise<boolean> {
  const e = useAppInstalable.getState().instalable;
  if (!e) return false;
  await e.prompt();
  const { outcome } = await e.userChoice;
  useAppInstalable.setState({ instalable: null });
  return outcome === "accepted";
}
