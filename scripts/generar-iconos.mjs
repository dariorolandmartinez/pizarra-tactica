// Genera los PNG del icono de la app a partir de scripts/icono.svg (se ejecuta a mano, una vez).
// Uso: node scripts/generar-iconos.mjs
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const svg = readFileSync(new URL("./icono.svg", import.meta.url), "utf8");
const salidas = [
  { archivo: "public/iconos/icono-192.png", lado: 192, margen: 0 },
  { archivo: "public/iconos/icono-512.png", lado: 512, margen: 0 },
  // «maskable»: Android recorta el icono en círculo; el dibujo va dentro del 80 % central.
  { archivo: "public/iconos/icono-maskable-512.png", lado: 512, margen: 0.12 },
  { archivo: "app/apple-icon.png", lado: 180, margen: 0 },
  { archivo: "app/icon.png", lado: 64, margen: 0 },
];
const navegador = await chromium.launch();
const pagina = await navegador.newPage({ deviceScaleFactor: 1 });
for (const { archivo, lado, margen } of salidas) {
  const dentro = Math.round(lado * (1 - 2 * margen));
  await pagina.setViewportSize({ width: lado, height: lado });
  await pagina.setContent(
    `<body style="margin:0;background:#0e1116;display:grid;place-items:center;width:${lado}px;height:${lado}px">` +
      svg.replace("<svg ", `<svg width="${dentro}" height="${dentro}" `) +
      "</body>",
  );
  await pagina.screenshot({ path: archivo, omitBackground: false });
  console.log(archivo);
}
await navegador.close();
