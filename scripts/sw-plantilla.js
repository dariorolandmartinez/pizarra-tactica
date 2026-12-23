/* Programa que guarda la app en el dispositivo para que abra sin conexión (lo genera
 * scripts/generar-sw.mjs al compilar: VERSION y ARCHIVOS cambian con cada versión).
 *
 * - Al instalarse guarda todos los archivos de la app (salvo lo pesado de la IA de vídeo).
 * - Sirve la app desde lo guardado: abre igual con o sin internet.
 * - Una versión nueva se queda esperando hasta que Darío pulsa «Actualizar» (nunca recarga sola).
 * - Lo de la IA de vídeo (MediaPipe y sus modelos) se guarda la primera vez que se usa.
 */
const VERSION = "__VERSION__";
const ARCHIVOS = __ARCHIVOS__;
const CACHE = "pizarra-app-" + VERSION;
const CACHE_IA = "pizarra-ia-video";
const BASE = new URL("./", self.location.href).pathname;

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(ARCHIVOS.map((a) => BASE + a));
      // La primera vez no hay versión anterior que respetar: se activa ya.
      if (!self.registration.active) await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    (async () => {
      for (const clave of await caches.keys()) {
        if (clave.startsWith("pizarra-app-") && clave !== CACHE) await caches.delete(clave);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (evento) => {
  if (evento.data && evento.data.tipo === "actualizar") self.skipWaiting();
  if (evento.data && evento.data.tipo === "version" && evento.ports[0]) {
    evento.ports[0].postMessage(VERSION);
  }
});

async function guardadoAlUsar(peticion) {
  const cache = await caches.open(CACHE_IA);
  const guardada = await cache.match(peticion);
  if (guardada) return guardada;
  const respuesta = await fetch(peticion);
  if (respuesta.ok) await cache.put(peticion, respuesta.clone());
  return respuesta;
}

self.addEventListener("fetch", (evento) => {
  const peticion = evento.request;
  if (peticion.method !== "GET") return;
  // El arranque de los hilos (Web Workers) de Turbopack lleva su configuración tras «#params=»;
  // si se sirviera desde aquí, el hilo no la vería y no arrancaría. Se deja al navegador: sin
  // conexión el hilo falla y la app hace ese trabajo en el hilo principal (p. ej. el balón).
  if (peticion.destination === "worker" || peticion.destination === "sharedworker") return;
  const url = new URL(peticion.url);

  if (url.origin === self.location.origin && url.pathname.startsWith(BASE)) {
    let ruta = url.pathname.slice(BASE.length);
    if (ruta.startsWith("mediapipe/")) {
      evento.respondWith(guardadoAlUsar(peticion));
      return;
    }
    if (peticion.mode === "navigate") {
      if (ruta === "" || ruta.endsWith("/")) ruta += "index.html";
      evento.respondWith(
        (async () => {
          const cache = await caches.open(CACHE);
          return (
            (await cache.match(BASE + ruta)) ||
            fetch(peticion).catch(
              async () => (await cache.match(BASE + "index.html")) || Response.error(),
            )
          );
        })(),
      );
      return;
    }
    evento.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match(peticion, { ignoreSearch: true })) || fetch(peticion);
      })(),
    );
    return;
  }

  // Modelos de la IA de vídeo (se descargan de Google la primera vez que se analiza).
  if (url.hostname === "storage.googleapis.com" && url.pathname.includes("mediapipe-models")) {
    evento.respondWith(guardadoAlUsar(peticion));
  }
});
