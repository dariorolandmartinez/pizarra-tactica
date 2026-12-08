// Servidor estático mínimo para probar la exportación (`out/`) en local o en la red de casa.
// Uso: npm run build && npm run servir   (PUERTO=4000 y BASE_PATH=/repo opcionales)
import { createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { extname, join, normalize, resolve } from "node:path";

const RAIZ = resolve(process.env.CARPETA ?? "out");
const PUERTO = Number(process.env.PUERTO ?? 3000);
const BASE = (process.env.BASE_PATH ?? "").replace(/\/$/, "");

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

function archivoPara(ruta) {
  const limpia = normalize(decodeURIComponent(ruta)).replace(/^(\.\.[/\\])+/, "");
  const candidatos = [
    join(RAIZ, limpia),
    join(RAIZ, limpia, "index.html"),
    join(RAIZ, `${limpia}.html`),
  ];
  for (const c of candidatos) {
    if (!c.startsWith(RAIZ)) continue;
    try {
      if (statSync(c).isFile()) return c;
    } catch {
      // siguiente candidato
    }
  }
  return null;
}

createServer((req, res) => {
  let ruta = new URL(req.url ?? "/", "http://x").pathname;
  if (BASE) {
    if (!ruta.startsWith(BASE)) {
      res.writeHead(302, { Location: `${BASE}/` }).end();
      return;
    }
    ruta = ruta.slice(BASE.length) || "/";
  }
  const archivo = archivoPara(ruta);
  if (!archivo) {
    res.writeHead(404, { "Content-Type": TIPOS[".html"] });
    createReadStream(join(RAIZ, "404.html"))
      .on("error", () => res.end("404"))
      .pipe(res);
    return;
  }
  res.writeHead(200, {
    "Content-Type": TIPOS[extname(archivo)] ?? "application/octet-stream",
    "Cache-Control": "no-cache",
  });
  createReadStream(archivo).pipe(res);
}).listen(PUERTO, "0.0.0.0", () => {
  console.log(`Sirviendo ${RAIZ} en:`);
  console.log(`  http://localhost:${PUERTO}${BASE}/`);
  for (const ifaces of Object.values(networkInterfaces())) {
    for (const i of ifaces ?? []) {
      if (i.family === "IPv4" && !i.internal)
        console.log(`  http://${i.address}:${PUERTO}${BASE}/`);
    }
  }
});
