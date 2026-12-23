/** Cómo está la copia en la cuenta de Google respecto a lo de este dispositivo. */
export type EstadoSincronizacion =
  /** Nunca se ha conectado la cuenta de Google en este dispositivo. */
  | { readonly tipo: "sin-cuenta" }
  /** Hay cambios hechos aquí después de la última sincronización (o nunca se ha sincronizado). */
  | { readonly tipo: "pendiente"; readonly ultima: number | null }
  /** Todo lo de aquí está subido. */
  | { readonly tipo: "al-dia"; readonly ultima: number };

export function estadoDeSincronizacion(d: {
  readonly conectado: boolean;
  /** Cuándo empezó la última sincronización que salió bien. */
  readonly ultima: number | null;
  /** Último cambio hecho aquí que viaja con la cuenta (0 si no se sabe de ninguno). */
  readonly ultimoCambio: number;
}): EstadoSincronizacion {
  if (!d.conectado && d.ultima === null) return { tipo: "sin-cuenta" };
  if (d.ultima === null || d.ultimoCambio > d.ultima)
    return { tipo: "pendiente", ultima: d.ultima };
  return { tipo: "al-dia", ultima: d.ultima };
}
