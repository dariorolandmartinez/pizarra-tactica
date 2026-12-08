// Copia el motor de visión de MediaPipe (wasm) a public/ para que la app lo sirva ella misma.
// Se ejecuta antes de compilar y del modo desarrollo; la carpeta no se sube al repositorio.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const origen = join(raiz, "node_modules/@mediapipe/tasks-vision/wasm");
const destino = join(raiz, "public/mediapipe");
mkdirSync(destino, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
  copyFileSync(join(origen, f), join(destino, f));
}
console.log("Motor de visión copiado a public/mediapipe");
