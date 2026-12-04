/** Descripción legible del navegador y el dispositivo para el panel de diagnóstico. */
export interface InfoNavegador {
  readonly nombre: string;
  readonly version: string;
  readonly sistema: string;
  readonly modelo: string | null;
}

/** Subconjunto de `NavigatorUAData.getHighEntropyValues()` que nos interesa. */
export interface DatosUA {
  readonly platform?: string;
  readonly platformVersion?: string;
  readonly model?: string;
  readonly fullVersionList?: ReadonlyArray<{ readonly brand: string; readonly version: string }>;
}

const MARCAS_PREFERIDAS = [
  "Microsoft Edge",
  "Google Chrome",
  "Opera",
  "Samsung Internet",
  "Chromium",
];

function sistemaDesdeUA(ua: string): string {
  const android = /Android\s([\d.]+)/.exec(ua);
  if (android) return `Android ${android[1]}`;
  const ios = /(?:iPhone|iPad|CPU) OS (\d+[_\d]*)/.exec(ua);
  if (ios?.[1]) return `iOS ${ios[1].replace(/_/g, ".")}`;
  if (/Macintosh/.test(ua)) return "macOS";
  if (/Windows NT/.test(ua)) return "Windows";
  if (/CrOS/.test(ua)) return "ChromeOS";
  if (/Linux/.test(ua)) return "Linux";
  return "desconocido";
}

function navegadorDesdeUA(ua: string): { nombre: string; version: string } {
  const reglas: ReadonlyArray<readonly [string, RegExp]> = [
    ["Microsoft Edge", /Edg(?:A|iOS)?\/([\d.]+)/],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/],
    ["Opera", /OPR\/([\d.]+)/],
    ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/],
    ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/],
    ["Safari", /Version\/([\d.]+).*Safari/],
  ];
  for (const [nombre, re] of reglas) {
    const m = re.exec(ua);
    if (m?.[1]) return { nombre, version: m[1] };
  }
  return { nombre: "desconocido", version: "" };
}

/**
 * Prefiere los Client Hints de alta entropía (Chrome/Edge dan versión completa y modelo del
 * dispositivo) y recurre al user agent clásico en los demás navegadores.
 */
export function describirNavegador(ua: string, datos?: DatosUA | null): InfoNavegador {
  const desdeUA = navegadorDesdeUA(ua);
  let nombre = desdeUA.nombre;
  let version = desdeUA.version;
  const lista = datos?.fullVersionList;
  if (lista && lista.length > 0) {
    const marca =
      MARCAS_PREFERIDAS.map((m) => lista.find((b) => b.brand === m)).find(Boolean) ?? null;
    if (marca) {
      nombre = marca.brand;
      version = marca.version;
    }
  }
  let sistema = sistemaDesdeUA(ua);
  if (datos?.platform) {
    sistema = datos.platformVersion ? `${datos.platform} ${datos.platformVersion}` : datos.platform;
  }
  const modelo = datos?.model ? datos.model : null;
  return { nombre, version, sistema, modelo };
}
