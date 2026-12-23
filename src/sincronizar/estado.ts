"use client";

import { create } from "zustand";
import {
  ID_CLIENTE_COMPILADO,
  iniciarSesion,
  sincronizar,
  type ResumenSincronizacion,
} from "./google";
import { EVENTO_CAMBIO_LOCAL, guardarAjuste, leerAjuste, ultimoCambioLocal } from "@/storage/db";
import { useCambiosPartido } from "@/store/cambiosPartido";

/**
 * Estado de la sincronización con la cuenta de Google, el mismo en todas las secciones (menú,
 * editor y Ajustes), y la acción de sincronizar a mano.
 */
export interface UltimaSincronizacion {
  readonly t: number;
  readonly resumen: ResumenSincronizacion;
}

interface EstadoSinc {
  cargado: boolean;
  conectado: boolean;
  ultima: UltimaSincronizacion | null;
  ultimoCambio: number;
  /** ID de cliente pegado en Ajustes (solo si la app se compiló sin el suyo). */
  idPegado: string | null;
  ocupado: boolean;
  /** Lo que está haciendo o lo que ha hecho («Sincronizado: …»). */
  mensaje: string | null;
  error: string | null;
}

export const useSinc = create<EstadoSinc>(() => ({
  cargado: false,
  conectado: false,
  ultima: null,
  ultimoCambio: 0,
  idPegado: null,
  ocupado: false,
  mensaje: null,
  error: null,
}));

const reloj = () => Date.now();
let escuchando = false;

/** Lee el estado guardado y se queda atento a los cambios (también de otras pestañas). */
export async function cargarEstadoSinc(): Promise<void> {
  if (!escuchando && typeof window !== "undefined") {
    escuchando = true;
    const refrescar = () => useSinc.setState({ ultimoCambio: ultimoCambioLocal() });
    window.addEventListener(EVENTO_CAMBIO_LOCAL, refrescar);
    window.addEventListener("storage", refrescar);
  }
  const [id, conectado, ultima] = await Promise.all([
    leerAjuste<string | null>("google-id-cliente", null),
    leerAjuste<boolean>("google-conectado", false),
    leerAjuste<UltimaSincronizacion | null>("google-ultima", null),
  ]);
  useSinc.setState({
    idPegado: id,
    conectado,
    ultima,
    ultimoCambio: ultimoCambioLocal(),
    cargado: true,
  });
}

export function idClienteActual(): string {
  return ID_CLIENTE_COMPILADO || useSinc.getState().idPegado || "";
}

export async function fijarIdPegado(id: string | null): Promise<void> {
  await guardarAjuste("google-id-cliente", id);
  useSinc.setState({ idPegado: id });
}

export async function marcarDesconectado(): Promise<void> {
  await guardarAjuste("google-conectado", false);
  useSinc.setState({
    conectado: false,
    mensaje: "Sesión cerrada en este dispositivo. Tus datos siguen aquí.",
    error: null,
  });
}

/** Junta lo de este dispositivo con la cuenta de Google (abre la ventana de Google si hace falta). */
export async function sincronizarAhora(): Promise<boolean> {
  if (useSinc.getState().ocupado) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    useSinc.setState({
      error: "Sin conexión: sincroniza cuando vuelvas a tener internet. Tus cambios siguen aquí.",
      mensaje: null,
    });
    return false;
  }
  const idCliente = idClienteActual();
  if (!idCliente) {
    useSinc.setState({ error: "Falta configurar la cuenta de Google en Ajustes.", mensaje: null });
    return false;
  }
  // Lo que se cambie mientras se sincroniza quedará como «sin subir» (cuenta desde el inicio).
  const inicio = reloj();
  useSinc.setState({ ocupado: true, error: null, mensaje: "Conectando con Google…" });
  try {
    const token = await iniciarSesion(idCliente, reloj);
    await guardarAjuste("google-conectado", true);
    useSinc.setState({ conectado: true });
    const resumen = await sincronizar(token, reloj(), (m) => useSinc.setState({ mensaje: m }));
    const ultima = { t: inicio, resumen };
    await guardarAjuste("google-ultima", ultima);
    useSinc.setState({
      ultima,
      ultimoCambio: ultimoCambioLocal(),
      mensaje:
        `Sincronizado: ${resumen.ejercicios} ejercicios, ${resumen.partidos} partidos y ${resumen.clips} clips` +
        (resumen.subidos || resumen.bajados
          ? ` (${resumen.subidos} clips subidos, ${resumen.bajados} bajados).`
          : "."),
    });
    useCambiosPartido.getState().avisar();
    return true;
  } catch (e) {
    useSinc.setState({
      mensaje: null,
      error: e instanceof Error ? e.message : "No se pudo sincronizar",
    });
    return false;
  } finally {
    useSinc.setState({ ocupado: false });
  }
}
