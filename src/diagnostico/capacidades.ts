import { describirNavegador, type DatosUA, type InfoNavegador } from "./navegador";

interface NavigatorUAData {
  getHighEntropyValues(claves: string[]): Promise<DatosUA>;
}

/** Lee navegador, versión y modelo (Client Hints si existen). Solo en el navegador. */
export async function obtenerInfoNavegador(): Promise<InfoNavegador> {
  const uaData = (navigator as Navigator & { userAgentData?: NavigatorUAData }).userAgentData;
  let datos: DatosUA | null = null;
  if (uaData?.getHighEntropyValues) {
    datos = await uaData
      .getHighEntropyValues(["platformVersion", "model", "fullVersionList"])
      .catch(() => null);
  }
  return describirNavegador(navigator.userAgent, datos);
}

export function describirPantalla(): string {
  const dpr = window.devicePixelRatio || 1;
  return `${window.innerWidth}×${window.innerHeight} px CSS · densidad ${dpr.toFixed(2)}x · táctil: ${
    navigator.maxTouchPoints > 0 ? `sí (${navigator.maxTouchPoints} puntos)` : "no"
  }`;
}
