// Después de `next build`: escribe out/sw.js con la lista de archivos de esta versión.
// Lo pesado de la IA de vídeo (out/mediapipe, ~15 MB) no entra: se guarda al usarlo.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const OUT = "out";
const FUERA = [/^mediapipe\//, /^sw\.js$/, /\.map$/, /^404\/?/];

function recorrer(carpeta) {
  return readdirSync(carpeta).flatMap((nombre) => {
    const ruta = join(carpeta, nombre);
    return statSync(ruta).isDirectory() ? recorrer(ruta) : [ruta];
  });
}

const archivos = recorrer(OUT)
  .map((r) => relative(OUT, r).split(sep).join("/"))
  .filter((r) => !FUERA.some((f) => f.test(r)))
  .sort();
const huella = createHash("sha256");
for (const a of archivos) huella.update(a).update(readFileSync(join(OUT, a)));
const version = huella.digest("hex").slice(0, 12);
const plantilla = readFileSync(new URL("./sw-plantilla.js", import.meta.url), "utf8");
writeFileSync(
  join(OUT, "sw.js"),
  plantilla.replace("__VERSION__", version).replace("__ARCHIVOS__", JSON.stringify(archivos)),
);
const peso = archivos.reduce((s, a) => s + statSync(join(OUT, a)).size, 0);
console.log(
  `sw.js: versión ${version}, ${archivos.length} archivos, ${(peso / 1e6).toFixed(1)} MB`,
);
