"use client";

import { useSyncExternalStore } from "react";

/** Secciones de la suite además de la pizarra. */
export type ModuloSuite = "sesiones" | "partidos" | "clips" | "jugadores" | "ajustes";

export const MODULOS_SUITE: readonly ModuloSuite[] = [
  "sesiones",
  "partidos",
  "clips",
  "jugadores",
  "ajustes",
];

/**
 * Navegación por el hash: funciona en hosting estático y con «Atrás». `#/` (o `#/pizarra`) es la
 * pizarra con «Mis ejercicios», `#/ejercicio/<id>` el editor y `#/<sección>` el resto de la suite.
 */
export type Ruta =
  | { readonly vista: "biblioteca" }
  | { readonly vista: "ejercicio"; readonly id: string }
  | { readonly vista: "modulo"; readonly modulo: ModuloSuite }
  | { readonly vista: "partido"; readonly id: string }
  | { readonly vista: "sesion"; readonly id: string };

export function leerRuta(hash: string): Ruta {
  const m = /^#\/ejercicio\/([\w-]+)$/.exec(hash);
  if (m?.[1]) return { vista: "ejercicio", id: m[1] };
  const p = /^#\/partidos\/([\w-]+)$/.exec(hash);
  if (p?.[1]) return { vista: "partido", id: p[1] };
  const se = /^#\/sesiones\/([\w-]+)$/.exec(hash);
  if (se?.[1]) return { vista: "sesion", id: se[1] };
  const s = /^#\/([a-z]+)$/.exec(hash)?.[1];
  if (s && (MODULOS_SUITE as readonly string[]).includes(s)) {
    return { vista: "modulo", modulo: s as ModuloSuite };
  }
  return { vista: "biblioteca" };
}

export function hashDe(r: Ruta): string {
  if (r.vista === "ejercicio") return `#/ejercicio/${r.id}`;
  if (r.vista === "modulo") return `#/${r.modulo}`;
  if (r.vista === "partido") return `#/partidos/${r.id}`;
  if (r.vista === "sesion") return `#/sesiones/${r.id}`;
  return "#/";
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
