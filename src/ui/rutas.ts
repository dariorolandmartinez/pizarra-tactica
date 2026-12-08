"use client";

import { useSyncExternalStore } from "react";

/** Navegación por el hash (#/ y #/ejercicio/<id>): funciona en hosting estático y con «Atrás». */
export type Ruta =
  { readonly vista: "biblioteca" } | { readonly vista: "ejercicio"; readonly id: string };

export function leerRuta(hash: string): Ruta {
  const m = /^#\/ejercicio\/([\w-]+)$/.exec(hash);
  return m?.[1] ? { vista: "ejercicio", id: m[1] } : { vista: "biblioteca" };
}

export function hashDe(r: Ruta): string {
  return r.vista === "ejercicio" ? `#/ejercicio/${r.id}` : "#/";
}

function suscribir(cb: () => void): () => void {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

export function useRuta(): Ruta {
  const hash = useSyncExternalStore(
    suscribir,
    () => window.location.hash,
    () => "",
  );
  return leerRuta(hash);
}

export function navegar(r: Ruta): void {
  window.location.hash = hashDe(r);
}
