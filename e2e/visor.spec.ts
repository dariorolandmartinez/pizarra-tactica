import fs from "node:fs";
import path from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";

const MEDIOS = path.join(__dirname, "medios");

async function pixelesDibujados(lienzo: Locator): Promise<number> {
  return lienzo.evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++;
    return n;
  });
}

async function abrir(page: Page, archivo: string) {
  const [selector] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Abrir vídeo o imagen para explicar" }).click(),
  ]);
  await selector.setFiles(path.join(MEDIOS, archivo));
  await page.getByTestId("visor-media").waitFor();
}

async function trazar(page: Page, lienzo: Locator, a: [number, number], b: [number, number]) {
  const r = (await lienzo.boundingBox())!;
  await page.mouse.move(r.x + r.width * a[0], r.y + r.height * a[1]);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(
      r.x + r.width * (a[0] + ((b[0] - a[0]) * i) / 10),
      r.y + r.height * (a[1] + ((b[1] - a[1]) * i) / 10),
    );
  }
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
  await page.reload();
  await page.getByTestId("biblioteca").waitFor();
});

test("abrir un vídeo, pausarlo al dibujar, borrar con la goma y deshacer", async ({ page }) => {
  await abrir(page, "clip.mp4");
  const visor = page.getByTestId("visor-media");
  const video = visor.locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);

  await visor.getByRole("button", { name: "Reproducir" }).click();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0.2);

  const lienzo = visor.getByTestId("lienzo-anotaciones");
  await visor.getByRole("button", { name: "Círculo" }).click();
  await trazar(page, lienzo, [0.4, 0.4], [0.6, 0.6]);
  expect(await video.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  const conDibujo = await pixelesDibujados(lienzo);
  expect(conDibujo).toBeGreaterThan(0);

  await visor.getByRole("button", { name: /^Goma/ }).click();
  await trazar(page, lienzo, [0.5, 0.5], [0.501, 0.501]);
  expect(await pixelesDibujados(lienzo)).toBe(0);
  await visor.getByRole("button", { name: "Deshacer" }).click();
  expect(await pixelesDibujados(lienzo)).toBe(conDibujo);

  const t0 = await video.evaluate((v: HTMLVideoElement) => v.currentTime);
  await visor.getByRole("button", { name: "Fotograma siguiente" }).click();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(t0);

  await visor.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByTestId("visor-media")).toHaveCount(0);
});

test("abrir una imagen, dibujar y hacer una captura", async ({ page }) => {
  await abrir(page, "foto.png");
  const visor = page.getByTestId("visor-media");
  await expect(visor.getByRole("button", { name: "Fotograma siguiente" })).toHaveCount(0);
  const lienzo = visor.getByTestId("lienzo-anotaciones");
  await visor.getByRole("button", { name: "Flecha", exact: true }).click();
  await trazar(page, lienzo, [0.3, 0.6], [0.6, 0.4]);
  expect(await pixelesDibujados(lienzo)).toBeGreaterThan(0);
  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    visor.getByRole("button", { name: /^Captura/ }).click(),
  ]);
  expect(descarga.suggestedFilename()).toMatch(/^captura-\d{8}-\d{6}\.png$/);
});

async function irA(video: Locator, t: number) {
  await video.evaluate(
    (v: HTMLVideoElement, tt: number) =>
      new Promise<void>((res) => {
        v.pause();
        v.addEventListener("seeked", () => res(), { once: true });
        v.currentTime = tt;
      }),
    t,
  );
}

test("clips: marcar inicio y fin, dibujar, guardar en una carpeta nueva, abrir y descargar", async ({
  page,
}) => {
  await page.goto("/#/clips");
  await page.getByTestId("modulo-clips").waitFor();
  const [selector] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Abrir vídeo" }).click(),
  ]);
  await selector.setFiles(path.join(MEDIOS, "clip.mp4"));
  const visor = page.getByTestId("visor-media");
  const video = visor.locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);

  await expect(visor.getByRole("button", { name: "Guardar clip" })).toBeDisabled();
  await irA(video, 0.4);
  await visor.getByRole("button", { name: "Marcar inicio del clip" }).click();
  await irA(video, 1.6);
  await visor.getByRole("button", { name: "Marcar fin del clip" }).click();
  await expect(visor.getByTestId("tramo-clip")).toBeVisible();

  // Dibujo en el segundo 1: se ve ahí y desaparece al moverse.
  await irA(video, 1);
  const lienzo = visor.getByTestId("lienzo-anotaciones");
  await visor.getByRole("button", { name: "Flecha", exact: true }).click();
  await trazar(page, lienzo, [0.3, 0.6], [0.6, 0.4]);
  expect(await pixelesDibujados(lienzo)).toBeGreaterThan(0);
  await irA(video, 1.5);
  await expect.poll(() => pixelesDibujados(lienzo)).toBe(0);
  await visor.getByRole("button", { name: /Ir al dibujo del/ }).click();
  await expect.poll(() => pixelesDibujados(lienzo)).toBeGreaterThan(0);

  await visor.getByRole("button", { name: "Guardar clip" }).click();
  const dialogo = page.getByRole("dialog", { name: "Guardar clip" });
  await dialogo.getByLabel("Nombre", { exact: true }).fill("Salida por dentro");
  await dialogo.getByLabel("Carpeta").selectOption({ label: "+ Nueva carpeta…" });
  await dialogo.getByLabel("Nombre de la carpeta nueva").fill("Pack Maracena");
  await dialogo.getByRole("button", { name: "Guardar clip" }).click();
  await expect(visor.getByRole("status")).toHaveText("Clip guardado en «Pack Maracena»");
  await visor.getByRole("button", { name: "Cerrar" }).click();

  // En la lista, dentro de su carpeta.
  await expect(page.getByTestId("tarjeta-clip")).toHaveCount(1);
  await expect(page.getByRole("tab", { name: /Pack Maracena\s*1/ })).toBeVisible();
  await expect(page.getByText("Con dibujos")).toBeVisible();

  // Abrir el clip guardado: dura lo recortado y conserva el dibujo.
  await page.getByRole("button", { name: "Ver Salida por dentro" }).click();
  await expect(visor.getByText("Salida por dentro")).toBeVisible();
  const duracion = await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.duration))
    .toBeGreaterThan(0.4)
    .then(() => video.evaluate((v: HTMLVideoElement) => v.duration));
  expect(duracion).toBeLessThan(2.05);
  await expect(visor.getByRole("button", { name: /Ir al dibujo del/ })).toHaveCount(1);
  await visor.getByRole("button", { name: "Cerrar" }).click();

  // Descargar.
  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Descargar Salida por dentro" }).click(),
  ]);
  expect(descarga.suggestedFilename()).toMatch(/\.mp4$/);
  // Con dibujos: la imagen se congela 3 s en el dibujo, así que dura 3 s más que el clip.
  const ruta = test.info().outputPath("con-dibujos.mp4");
  await descarga.saveAs(ruta);
  const base64 = fs.readFileSync(ruta).toString("base64");
  const durExportado = await page.evaluate(async (b64: string) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const v = document.createElement("video");
    v.src = URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
    await new Promise((res, rej) => {
      v.onloadedmetadata = res;
      v.onerror = rej;
    });
    return v.duration;
  }, base64);
  expect(durExportado).toBeGreaterThan(duracion + 2.5);
  expect(durExportado).toBeLessThan(duracion + 3.6);
});

test("partidos con vídeo: etiquetar en el vídeo y guardar la jugada como clip en la carpeta del partido", async ({
  page,
}) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Atarfe");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  const [selector] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Elegir vídeo de la 1ª parte").click(),
  ]);
  await selector.setFiles(path.join(MEDIOS, "clip.mp4"));
  const video = page.getByTestId("partido").locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);
  await irA(video, 1.2);
  // Con la tecla rápida (T = tiro a puerta).
  await page.keyboard.press("t");
  await expect(page.getByTestId("ultima-jugada")).toContainText("Tiro a puerta");

  await page.getByRole("tab", { name: /Jugadas/ }).click();
  await page.getByRole("button", { name: "Guardar como clip" }).click();
  await expect(page.getByRole("status").filter({ hasText: "clip guardado" })).toContainText(
    "vs Atarfe",
  );
  // «Ver» abre el visor con el tramo ya marcado.
  await page.getByRole("button", { name: "Ver", exact: true }).click();
  await expect(page.getByTestId("visor-media").getByTestId("tramo-clip")).toBeVisible();
  await page.getByTestId("visor-media").getByRole("button", { name: "Cerrar" }).click();

  await page.goto("/#/clips");
  await expect(page.getByTestId("tarjeta-clip")).toHaveCount(1);
  await expect(page.getByRole("tab", { name: /vs Atarfe/ })).toBeVisible();
});

test("partido con vídeo: marcar jugadas, preguntar, guardar el análisis y los clips en el partido", async ({
  page,
}) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Maracena");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  const [selector] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Elegir vídeo de la 1ª parte").click(),
  ]);
  await selector.setFiles(path.join(MEDIOS, "clip.mp4"));
  const video = page.getByTestId("partido").locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);
  await irA(video, 0.8);
  await page.keyboard.press("p");
  await irA(video, 1.4);
  await page.keyboard.press("r");

  await page.getByRole("tab", { name: "Estadísticas" }).click();
  const analista = page.getByTestId("analista");
  await analista.getByLabel("Pregunta al analista").fill("¿Cuántas pérdidas hemos tenido?");
  await analista.getByRole("button", { name: "Preguntar", exact: true }).click();
  await expect(page.getByTestId("respuesta-analista").last()).toContainText("hay 1 pérdidas");
  await page.getByRole("button", { name: "Guardar en el partido" }).last().click();
  await expect(page.getByRole("button", { name: "Guardado en el partido ✓" })).toBeVisible();

  await page.getByRole("tab", { name: /Jugadas y clips/ }).click();
  // La pérdida y la recuperación van seguidas: son un mismo momento y un solo clip.
  await expect(page.getByTestId("momento")).toHaveCount(1);
  await expect(page.getByTestId("momento")).toContainText("Pérdida → Recuperación");
  await page.getByRole("button", { name: "Guardar como clip" }).click();
  await expect(page.getByRole("status").filter({ hasText: "clip guardado" })).toBeVisible();
  await expect(page.getByTestId("clip-partido")).toHaveCount(1);
  await page.getByRole("tab", { name: "Estadísticas" }).click();
  await expect(page.getByTestId("analisis-guardado")).toHaveCount(1);
  await page.goto("/#/partidos");
  await expect(page.getByTestId("tarjeta-partido")).toContainText("1 análisis guardado · 1 clip");
});

test("clips con IA: «salidas de balón contra Granada» elige el partido y guarda sus clips en su carpeta", async ({
  page,
}) => {
  await page.goto("/#/partidos");
  for (const rival of ["Granada", "Atarfe"]) {
    await page.getByRole("button", { name: "+ Nuevo partido" }).click();
    await page.getByRole("textbox", { name: "Rival" }).fill(rival);
    await page.getByRole("button", { name: "Crear y empezar" }).click();
    await page.getByTestId("partido").waitFor();
    if (rival === "Granada") {
      const [selector] = await Promise.all([
        page.waitForEvent("filechooser"),
        page.getByText("Elegir vídeo de la 1ª parte").click(),
      ]);
      await selector.setFiles(path.join(MEDIOS, "clip.mp4"));
      const video = page.getByTestId("partido").locator("video");
      await expect
        .poll(() => video.evaluate((v: HTMLVideoElement) => v.duration))
        .toBeGreaterThan(1);
      // Dos salidas de balón (tecla B) y una pérdida.
      await irA(video, 0.6);
      await page.keyboard.press("b");
      await irA(video, 1.2);
      await page.keyboard.press("p");
      await irA(video, 1.8);
      await page.keyboard.press("b");
    }
    await page.getByRole("button", { name: "Volver a partidos" }).click();
  }

  // Sin recargar (el vídeo elegido sigue en memoria): a Clips por el menú.
  await page.getByRole("link", { name: /Clips y patrones/ }).click();
  const ia = page.getByTestId("clips-con-ia");
  await ia.getByLabel("Buscar jugadas").fill("guárdame las salidas de balón contra Granada");
  await expect(ia.getByLabel("Partido de los clips").locator("option:checked")).toHaveText(
    /vs Granada/,
  );
  await expect(ia.getByTestId("cuenta-jugadas")).toHaveText("2 jugadas encontradas");
  // Las dos salidas están seguidas (1,2 s): un solo momento y un solo clip.
  await ia.getByRole("button", { name: "Guardar como clip" }).click();
  await expect(ia.getByRole("status").filter({ hasText: "clip guardado" })).toContainText(
    "Salidas de balón · vs Granada",
  );
  await expect(page.getByTestId("tarjeta-clip")).toHaveCount(1);
  await expect(page.getByRole("tab", { name: /Salidas de balón · vs Granada/ })).toBeVisible();
});

test("cada jugada queda recortada: «Ver» y «Guardar clip» sin volver a elegir el vídeo", async ({
  page,
}) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Loja");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  const [selector] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Elegir vídeo de la 1ª parte").click(),
  ]);
  await selector.setFiles(path.join(MEDIOS, "clip.mp4"));
  const video = page.getByTestId("partido").locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);
  await irA(video, 1.5);
  await page.keyboard.press("b");
  await page.getByRole("tab", { name: /Jugadas y clips/ }).click();
  await expect(page.getByTestId("miniatura-jugada")).toHaveCount(1);

  // Al recargar, el vídeo del partido ya no está elegido; el clip de la jugada sí.
  await page.reload();
  await page.getByRole("tab", { name: /Jugadas y clips/ }).click();
  await page.getByRole("button", { name: "Ver", exact: true }).click();
  const visor = page.getByTestId("visor-media");
  await expect(visor.getByTestId("tramo-clip")).toBeVisible();
  await expect(page.getByText("elige el vídeo de la 1ª parte")).toHaveCount(0);
  await visor.getByRole("button", { name: "Cerrar" }).click();
  await page.getByRole("button", { name: "Guardar como clip" }).click();
  await expect(page.getByRole("status").filter({ hasText: "clip guardado" })).toContainText(
    "vs Loja",
  );
  await expect(page.getByTestId("clip-partido")).toHaveCount(1);
});

test("buscador con frases: «pérdidas en campo contrario» y «con paredes» nunca se quedan en 0 sin explicarlo", async ({
  page,
}) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Baza");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  const [selector] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Elegir vídeo de la 1ª parte").click(),
  ]);
  await selector.setFiles(path.join(MEDIOS, "clip.mp4"));
  const video = page.getByTestId("partido").locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);
  await irA(video, 1.2);
  await page.keyboard.press("p"); // pérdida sin campo (como las de la IA)
  await page.getByRole("tab", { name: /Jugadas y clips/ }).click();
  await page.getByLabel("Buscar jugadas").fill("pérdidas en campo contrario");
  await expect(page.getByTestId("entendido")).toContainText("Pérdidas en campo rival");
  // No se queda en 0: la enseña y avisa de que no tiene el campo marcado.
  await expect(page.getByTestId("cuenta-jugadas")).toHaveText("1 jugada encontrada");
  const aviso = page.getByTestId("aviso-sin-zona");
  await expect(aviso).toContainText("1 no tiene el campo marcado");
  await page.getByRole("button", { name: /campo rival/ }).click();
  await expect(aviso).toHaveCount(0);
  await expect(page.getByTestId("cuenta-jugadas")).toHaveText("1 jugada encontrada");
  // «con paredes»: nadie la ha etiquetado así; se ven igual y lo explica.
  await page.getByLabel("Buscar jugadas").fill("pérdidas con paredes");
  await expect(page.getByTestId("aviso-sin-etiqueta")).toContainText("paredes");
  await expect(page.getByTestId("cuenta-jugadas")).toHaveText("1 jugada encontrada");
});

test("posibles córners y tiros: la IA los propone, se confirman o se descartan y se entrena", async ({
  page,
}) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Posibles");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  const id = decodeURIComponent(page.url().split("#/partidos/")[1] ?? "");
  // 4 minutos «vistos»: jugadores repartidos y, en el minuto 2, todos juntos (como en un córner).
  await page.evaluate(async (partidoId) => {
    const fotogramas: unknown[] = [];
    for (let i = 0; i < 240 * 3; i++) {
      const t = i / 3;
      const juntos = t > 114 && t < 122;
      const xs = juntos ? [0.8, 0.81, 0.82, 0.83] : [0.1, 0.3, 0.5, 0.7, 0.9, 0.2 + (i % 7) * 0.1];
      fotogramas.push({
        t,
        balon: null,
        foco: { x: 0.5, y: 0.5 },
        giro: 0,
        personas: xs.map((x) => ({ x, y: 0.4, ancho: 0.02, alto: 0.06, color: null })),
      });
    }
    const bd = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open("pizarra-tactica");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise<void>((res, rej) => {
      const tx = bd.transaction("vision", "readwrite");
      tx.objectStore("vision").put({
        id: `${partidoId}|1`,
        partidoId,
        parte: 1,
        duracion: 240,
        fotogramas,
        recortes: [],
      });
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    bd.close();
  }, id);
  await page.reload();
  const panel = page.getByTestId("posibles-jugadas");
  await expect(panel).toBeVisible();
  const posibles = panel.getByTestId("posible");
  const n = await posibles.count();
  expect(n).toBeGreaterThanOrEqual(2);
  // Un córner: «Nuestro» lo apunta como córner a favor y deja de proponerse.
  const corner = posibles.filter({ hasText: "¿Córner?" }).first();
  await corner.getByRole("button", { name: "Nuestro" }).click();
  await expect(posibles).toHaveCount(n - 1);
  // Un tiro que no lo era: «No es».
  await posibles
    .filter({ hasText: "¿Tiro?" })
    .first()
    .getByRole("button", { name: "No es" })
    .click();
  await expect(posibles).toHaveCount(n - 2);
  await page.getByRole("tab", { name: /Estadísticas/ }).click();
  await expect(page.getByTestId("partido")).toContainText(/Córners?/);
  await page.getByRole("tab", { name: "Vídeo" }).click();
  await panel.getByRole("button", { name: "Entrenar con tus marcas" }).click();
  await expect(panel.getByRole("status")).toContainText(
    "Entrenada con lo que has marcado aquí: 1 córner, 0 tiros y 0 goles",
  );
  // Al volver a abrir, lo descartado sigue sin proponerse.
  await page.reload();
  await expect(page.getByTestId("posibles-jugadas").getByTestId("posible")).toHaveCount(n - 2);
});

test("la IA aprende: enseñarle los equipos, revisar sus jugadas y guardar su memoria", async ({
  page,
}) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Aprende");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  const id = decodeURIComponent(page.url().split("#/partidos/")[1] ?? "");
  // Lo que la IA «vio» en la 1ª parte (simulado): nosotros con el balón hasta 8 s y luego ellos.
  await page.evaluate(async (partidoId) => {
    const granate = [100, 70, 85];
    const blanco = [150, 155, 175];
    const imagen = async (c: number[]) => {
      const lienzo = document.createElement("canvas");
      lienzo.width = 40;
      lienzo.height = 100;
      const ctx = lienzo.getContext("2d")!;
      ctx.fillStyle = `rgb(${c.join(",")})`;
      ctx.fillRect(0, 0, 40, 100);
      return new Promise<Blob>((r) => lienzo.toBlob((b) => r(b!), "image/png"));
    };
    const fotogramas: unknown[] = [];
    for (let t = 0; t < 14; t += 0.33) {
      const cerca = t >= 8 ? blanco : granate;
      fotogramas.push({
        t,
        balon: null,
        foco: { x: 0.5, y: 0.6 },
        giro: t < 7 ? -1 : 1, // la cámara mira a la izquierda y luego a la derecha
        personas: [
          { x: 0.5, y: 0.55, ancho: 0.02, alto: 0.08, color: cerca },
          { x: 0.52, y: 0.55, ancho: 0.02, alto: 0.08, color: cerca },
          { x: 0.9, y: 0.5, ancho: 0.02, alto: 0.08, color: blanco },
          { x: 0.1, y: 0.5, ancho: 0.02, alto: 0.08, color: granate },
        ],
      });
    }
    const recortes: unknown[] = [];
    for (const [i, c] of [granate, granate, granate, blanco, blanco, blanco].entries()) {
      recortes.push({ id: `1-1-${i}`, t: 1, color: c, imagen: await imagen(c) });
    }
    const bd = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open("pizarra-tactica");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    await new Promise<void>((res, rej) => {
      const tx = bd.transaction("vision", "readwrite");
      tx.objectStore("vision").put({
        id: `${partidoId}|1`,
        partidoId,
        parte: 1,
        duracion: 14,
        fotogramas,
        recortes,
      });
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
    bd.close();
  }, id);
  await page.reload();

  const estado = page.getByTestId("estado-ensenanza");
  await expect(estado).toContainText("adivinando");
  await estado.getByRole("button", { name: "Enseñar a la IA quién es quién" }).click();
  const modal = page.getByTestId("ensenar-equipos");
  const recortes = modal.getByTestId("recorte-jugador");
  await expect(recortes).toHaveCount(6);
  await modal.getByRole("radio", { name: /^Mi equipo/ }).click();
  await recortes.nth(0).click();
  await recortes.nth(1).click();
  await modal.getByRole("radio", { name: /^Rival/ }).click();
  await recortes.nth(3).click();
  await recortes.nth(4).click();
  await modal.getByRole("button", { name: "Listo, aprende" }).click();
  await expect(page.getByTestId("informe-ia")).toContainText("aprendidos de 4 jugadores");
  await expect(estado).toContainText("ya sabe quién es quién: 4");
  // Cámara en el centro y atacamos hacia la derecha: la pérdida (cámara a la derecha) es en campo rival.
  await page.getByRole("button", { name: "Sí · en la 1ª atacamos →" }).click();
  await expect(page.getByTestId("informe-ia")).toContainText("1 en campo rival");

  // Revisar: ✓ en la pérdida que ha visto la IA.
  await page.getByRole("tab", { name: /Jugadas y clips/ }).click();
  const bien = page.getByRole("button", { name: /Pérdida.*está bien/ });
  await bien.click();
  await expect(bien).toHaveAttribute("aria-pressed", "true");
  // Con una sola revisión todavía no hay bastante para entrenarla, y lo dice.
  await page.getByRole("tab", { name: "Vídeo" }).click();
  await page.getByRole("button", { name: "Entrenar con mis revisiones" }).click();
  await expect(page.getByTestId("analisis-ia")).toContainText("revisa antes unas cuantas jugadas");

  // La memoria de la IA se guarda en un archivo y se vuelve a cargar.
  await page.getByRole("button", { name: "Volver a partidos" }).click();
  const memoria = page.getByTestId("memoria-ia");
  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    memoria.getByRole("button", { name: "Guardar en archivo" }).click(),
  ]);
  const archivo = test.info().outputPath("memoria.json");
  await descarga.saveAs(archivo);
  const contenido = fs.readFileSync(archivo, "utf8");
  expect(JSON.parse(contenido).tipo).toBe("memoria-ia-pizarra");
  const [elegir] = await Promise.all([
    page.waitForEvent("filechooser"),
    memoria.getByText("Cargar archivo").click(),
  ]);
  // Con el contenido (con la ruta, el navegador de pruebas no ve la carpeta de resultados).
  await elegir.setFiles({
    name: "memoria.json",
    mimeType: "application/json",
    buffer: Buffer.from(contenido),
  });
  await expect(memoria.getByRole("status")).toContainText("Memoria cargada");
});

test("añadir de golpe vídeos ya recortados (XbotGo) a los clips del partido", async ({ page }) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Armilla");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  await page.getByRole("tab", { name: /Jugadas y clips/ }).click();
  const video = fs.readFileSync(path.join(MEDIOS, "clip.mp4"));
  await page.getByLabel("Añadir vídeos de jugadas al partido").setInputFiles([
    { name: "Gol min 12.mp4", mimeType: "video/mp4", buffer: video },
    { name: "Ocasión min 20.mp4", mimeType: "video/mp4", buffer: video },
  ]);
  await expect(page.getByRole("status").filter({ hasText: "vídeos añadidos" })).toContainText(
    "2 vídeos",
  );
  await expect(page.getByTestId("clip-partido")).toHaveCount(2);
  await expect(page.getByTestId("clip-partido").first()).toContainText(/min/);
  // Los tres puntitos de cada clip: renombrar y borrar.
  await page.getByRole("button", { name: "Opciones de Gol min 12" }).click();
  await page.getByRole("menuitem", { name: "Renombrar" }).click();
  await page.getByLabel("Nombre del clip").fill("Golazo");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByTestId("clip-partido").filter({ hasText: "Golazo" })).toHaveCount(1);
  await page.getByRole("button", { name: "Opciones de Golazo" }).click();
  await page.getByRole("menuitem", { name: "Borrar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(page.getByTestId("clip-partido")).toHaveCount(1);
});

test("botonera encima del vídeo: mi equipo y rival sin bajar a los botones", async ({ page }) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Baza");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  const [selector] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Elegir vídeo de la 1ª parte").click(),
  ]);
  await selector.setFiles(path.join(MEDIOS, "clip.mp4"));
  const video = page.getByTestId("partido").locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);
  await page.getByRole("button", { name: "Marcar sobre el vídeo" }).click();
  const nosotros = page.getByTestId("botonera-video-nosotros");
  const rival = page.getByTestId("botonera-video-rival");
  await expect(nosotros).toBeVisible();
  await expect(rival).toContainText("Rival · Baza");
  await irA(video, 1);
  await nosotros.getByRole("button", { name: "Marcar Tiro fuera" }).click();
  await expect(page.getByTestId("ultima-jugada")).toContainText("Tiro fuera");
  await rival.getByRole("button", { name: "Marcar Córner en contra (rival)" }).click();
  await expect(page.getByTestId("ultima-jugada")).toContainText("Córner en contra");
  await rival.getByRole("button", { name: /Gol rival/ }).click();
  await expect(page.getByTestId("ultima-jugada")).toContainText("Gol rival");
  // Se queda abierta la próxima vez.
  await page.reload();
  await page.getByTestId("partido").waitFor();
  expect(await page.evaluate(() => localStorage.getItem("botonera-video"))).toBe("1");
});

test("una parte en dos vídeos: se ponen seguidos, se etiqueta en el segundo y la IA mira los dos", async ({
  page,
}) => {
  test.setTimeout(240000);
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Dos vídeos");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  const datos = fs.readFileSync(path.join(MEDIOS, "clip.mp4"));
  const [selector] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Elegir vídeo de la 1ª parte").click(),
  ]);
  // Elegidos en desorden: se ordenan por el nombre que les pone la cámara.
  await selector.setFiles([
    { name: "VID_002.mp4", mimeType: "video/mp4", buffer: datos },
    { name: "VID_001.mp4", mimeType: "video/mp4", buffer: datos },
  ]);
  const trozos = page.getByTestId("trozos-parte");
  await expect(trozos).toContainText("está en 2 vídeos");
  await expect(trozos.getByRole("button").first()).toContainText("1. VID_001.mp4");
  await expect(page.getByTestId("partido")).toContainText("0:04");

  // En el segundo vídeo, el segundo 1 es el 0:03 de la parte.
  await trozos.getByRole("button", { name: /2\. VID_002/ }).click();
  await expect(trozos.getByRole("button", { name: /2\. VID_002/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const video = page.getByTestId("partido").locator("video");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.duration)).toBeGreaterThan(1);
  await irA(video, 1);
  await page.keyboard.press("t");
  await expect(page.getByTestId("ultima-jugada")).toContainText("0:03");

  // La IA mira los dos vídeos de la parte seguidos.
  await page.getByRole("button", { name: /Analizar la 1ª parte con IA/ }).click();
  const informe = page.getByTestId("informe-ia");
  await expect(informe).toBeVisible({ timeout: 200000 });
  await expect(informe).toContainText("Fotogramas analizados");
});

test("analizar con IA: carga el modelo, mira el vídeo y da su informe", async ({ page }) => {
  test.setTimeout(240000);
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Prueba IA");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  const [selector] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByText("Elegir vídeo de la 1ª parte").click(),
  ]);
  await selector.setFiles(path.join(MEDIOS, "clip.mp4"));
  await page.getByRole("button", { name: /Analizar la 1ª parte con IA/ }).click();
  const informe = page.getByTestId("informe-ia");
  await expect(informe).toBeVisible({ timeout: 200000 });
  // El vídeo de prueba son barras de colores: no hay jugadores y lo avisa («pocos jugadores»).
  await expect(informe).toContainText("Fotogramas analizados");
  await expect(informe).toContainText("poco");

  // «Ver lo que ha visto la IA»: el vídeo con lo visto encima, imagen a imagen. Antes se cierra
  // «Enséñale quién es quién», que se abre solo tras el primer análisis.
  await page
    .getByRole("dialog", { name: "Enséñale a la IA quién es quién" })
    .getByRole("button", { name: "Ahora no" })
    .click();
  await page.getByRole("button", { name: "Ver lo que ha visto la IA · 1ª" }).click();
  const visto = page.getByTestId("ver-lo-visto");
  await expect(visto).toBeVisible();
  await expect(visto).toContainText("la IA vio el balón en 0 de");
  const estado = page.getByTestId("lo-visto-estado");
  await expect(estado).toContainText("no ha visto el balón");
  await visto.getByRole("button", { name: "Imagen siguiente de la IA" }).click();
  await expect(estado).toContainText("0:00");
  // El vídeo de prueba dura unos segundos: «+5 s» lo lleva hacia el final.
  await visto.getByRole("button", { name: "+5 s" }).click();
  await expect(estado).not.toContainText("0:00");
  await page.keyboard.press("Escape");
  await expect(visto).toHaveCount(0);
});

test("ajustes: cuenta de Google lista para entrar y copia en archivo que se guarda y se carga", async ({
  page,
}) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Huétor");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();

  await page.getByRole("link", { name: "Ajustes" }).click();
  const ajustes = page.getByTestId("modulo-ajustes");
  // El ID de cliente de la app viene puesto: no hay que pegar nada.
  await expect(ajustes.getByTestId("google-configurado")).toBeVisible();
  await expect(ajustes.getByTestId("google-sin-configurar")).toHaveCount(0);
  await expect(ajustes.getByRole("button", { name: "Iniciar sesión con Google" })).toBeVisible();
  await expect(ajustes).toContainText("no está verificada");

  // Copia en archivo: se guarda, se borra todo y al cargarla vuelve el partido.
  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    ajustes.getByRole("button", { name: "Guardar copia en archivo" }).click(),
  ]);
  const ruta = test.info().outputPath("copia.json");
  await descarga.saveAs(ruta);
  const contenido = fs.readFileSync(ruta, "utf8");
  expect(JSON.parse(contenido).tablas.partidos[0].rival).toBe("Huétor");
  await page.evaluate(
    () =>
      new Promise<void>((res) => {
        const r = indexedDB.deleteDatabase("pizarra-tactica");
        r.onsuccess = r.onerror = r.onblocked = () => res();
      }),
  );
  await page.reload();
  await page.goto("/#/ajustes");
  await page.getByLabel("Cargar copia de seguridad").setInputFiles({
    name: "copia.json",
    mimeType: "application/json",
    buffer: Buffer.from(contenido),
  });
  await expect(page.getByTestId("copia-archivo").locator("..").getByRole("status")).toContainText(
    "Copia cargada",
  );
  await page.goto("/#/partidos");
  await expect(page.getByTestId("tarjeta-partido")).toContainText("Huétor");
});

test("renombrar y borrar: un partido, todos los partidos y todos los clips", async ({ page }) => {
  for (const rival of ["Atarfe", "Loja", "Baza"]) {
    await page.goto("/#/partidos");
    await page.getByRole("button", { name: "+ Nuevo partido" }).click();
    await page.getByRole("textbox", { name: "Rival" }).fill(rival);
    await page.getByRole("button", { name: "Crear y empezar" }).click();
    await page.getByTestId("partido").waitFor();
  }
  await page.goto("/#/partidos");
  await expect(page.getByTestId("tarjeta-partido")).toHaveCount(3);
  await page.getByRole("button", { name: "Opciones del partido contra Baza" }).click();
  await page.getByRole("menuitem", { name: "Renombrar" }).click();
  await page.getByLabel("Nombre del rival").fill("Baza CF");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByTestId("modulo-partidos")).toContainText("vs Baza CF");
  await page.getByRole("button", { name: "Opciones del partido contra Loja" }).click();
  await page.getByRole("menuitem", { name: "Borrar" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(page.getByTestId("tarjeta-partido")).toHaveCount(2);
  await expect(page.getByTestId("modulo-partidos")).not.toContainText("Loja");
  await page.getByRole("button", { name: "Borrar todos los partidos" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(page.getByTestId("tarjeta-partido")).toHaveCount(0);
  await expect(page.getByText("Aún no tienes partidos")).toBeVisible();

  await page.goto("/#/clips");
  const video = fs.readFileSync(path.join(MEDIOS, "clip.mp4"));
  await page.getByLabel("Importar vídeos como clips").setInputFiles([
    { name: "Gol 1.mp4", mimeType: "video/mp4", buffer: video },
    { name: "Gol 2.mp4", mimeType: "video/mp4", buffer: video },
  ]);
  await expect(page.getByTestId("tarjeta-clip")).toHaveCount(2);
  await page.getByRole("button", { name: "Borrar Gol 1" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(page.getByTestId("tarjeta-clip")).toHaveCount(1);
  await page.getByRole("button", { name: "Borrar todos los clips y carpetas" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(page.getByTestId("tarjeta-clip")).toHaveCount(0);
  await expect(page.getByText("Aún no tienes clips")).toBeVisible();
});

/** Google de mentira para las pruebas: inicio de sesión inmediato y un Drive en memoria. */
async function googleDePrueba(page: Page, drive: Map<string, { nombre: string; datos: Buffer }>) {
  await page.route("https://accounts.google.com/gsi/client", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `window.google = { accounts: { oauth2: {
        initTokenClient: (c) => ({ requestAccessToken: () => c.callback({ access_token: "token", expires_in: 3600 }) }),
        revoke: () => {} } } };`,
    }),
  );
  let siguiente = 1;
  await page.route("https://www.googleapis.com/**", async (r) => {
    const req = r.request();
    const url = new URL(req.url());
    const metodo = req.method();
    if (metodo === "GET" && url.pathname === "/drive/v3/files") {
      const files = [...drive.entries()].map(([id, f]) => ({ id, name: f.nombre }));
      return r.fulfill({ json: { files } });
    }
    const id = url.pathname.split("/").pop()!;
    if (metodo === "GET" && url.searchParams.get("alt") === "media") {
      return r.fulfill({ body: drive.get(id)?.datos ?? Buffer.alloc(0) });
    }
    if (metodo === "PATCH") {
      drive.set(id, {
        nombre: drive.get(id)!.nombre,
        datos: req.postDataBuffer() ?? Buffer.alloc(0),
      });
      return r.fulfill({ json: { id } });
    }
    if (metodo === "DELETE") {
      drive.delete(id);
      return r.fulfill({ status: 204 });
    }
    if (metodo === "POST") {
      // multipart: metadatos (nombre) + archivo.
      const tipo = req.headers()["content-type"] ?? "";
      const limite = /boundary=(.+)$/.exec(tipo)![1]!;
      const cuerpo = req.postDataBuffer()!;
      const partes = cuerpo.toString("latin1").split(`--${limite}`).slice(1, -1);
      const contenido = (p: string) => p.slice(p.indexOf("\r\n\r\n") + 4, p.length - 2);
      const meta = JSON.parse(Buffer.from(contenido(partes[0]!), "latin1").toString("utf8"));
      const nuevo = `f${drive.size + 1}-${siguiente++}-${req.url().length}-${Math.random().toString(36).slice(2)}`;
      drive.set(nuevo, { nombre: meta.name, datos: Buffer.from(contenido(partes[1]!), "latin1") });
      return r.fulfill({ json: { id: nuevo } });
    }
    return r.fulfill({ status: 404 });
  });
}

test("sincronización visible: «Cambios sin subir», sincronizar desde el menú, el editor y sin red", async ({
  browser,
}) => {
  const drive = new Map<string, { nombre: string; datos: Buffer }>();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await googleDePrueba(page, drive);
  await page.goto("/#/partidos");
  const estado = page.getByTestId("estado-sinc");
  await expect(estado).toContainText("Sin cuenta de Google");

  // Conectar desde el menú (sin ir a Ajustes).
  await estado.getByRole("button", { name: "Conectar con Google" }).click();
  await expect(estado).toContainText("Todo subido");
  await expect(estado).toContainText("Última sincronización: ahora mismo");

  // Un cambio: avisa de que hay cambios sin subir.
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Albolote");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  await expect(estado).toContainText("Cambios sin subir");
  await estado.getByRole("button", { name: "Sincronizar" }).click();
  await expect(estado).toContainText("Todo subido");
  expect([...drive.values()].some((f) => f.datos.toString().includes("Albolote"))).toBe(true);

  // Desde el editor de un ejercicio (pantalla completa, sin menú lateral).
  await page.goto("/#/");
  await page.getByRole("button", { name: "Nuevo entrenamiento" }).click();
  await page.getByLabel("Nombre").fill("Rondo");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.getByRole("button", { name: "Menú" }).click();
  const enEditor = page.getByTestId("estado-sinc-editor");
  await expect(enEditor).toContainText("Cambios sin subir");
  await enEditor.getByRole("menuitem", { name: "Sincronizar" }).click();
  await expect(enEditor).toContainText("Todo subido");

  // En el móvil va en la barra de arriba.
  await page.goto("/#/partidos");
  await page.setViewportSize({ width: 412, height: 900 });
  await expect(page.getByTestId("estado-sinc-barra")).toContainText("Subido");

  // Sin internet: lo dice y los cambios siguen pendientes.
  await page.setViewportSize({ width: 1440, height: 900 });
  await ctx.setOffline(true);
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Peligros");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  await estado.getByRole("button", { name: "Sincronizar" }).click();
  await expect(estado).toContainText("Sin conexión");
  await expect(estado).toContainText("Cambios sin subir");
  await ctx.setOffline(false);
  await ctx.close();
});

test("cuenta de Google: dos dispositivos se sincronizan (crear y borrar)", async ({ browser }) => {
  const drive = new Map<string, { nombre: string; datos: Buffer }>();
  const dispositivo = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await googleDePrueba(page, drive);
    return page;
  };
  const sincronizarEn = async (page: Page) => {
    await page.goto("/#/ajustes");
    const ajustes = page.getByTestId("modulo-ajustes");
    const sinConfigurar = ajustes.getByTestId("google-sin-configurar");
    await expect(sinConfigurar.or(ajustes.getByTestId("google-configurado"))).toBeVisible();
    if (await sinConfigurar.isVisible()) {
      await ajustes
        .getByLabel("ID de cliente de Google")
        .fill("123-abc.apps.googleusercontent.com");
      await ajustes.getByRole("button", { name: "Guardar", exact: true }).click();
    }
    await ajustes
      .getByRole("button", { name: /Iniciar sesión con Google|Sincronizar ahora/ })
      .click();
    await expect(ajustes.getByRole("status").first()).toContainText("Sincronizado");
  };
  const nuevoPartido = async (page: Page, rival: string) => {
    await page.goto("/#/partidos");
    await page.getByRole("button", { name: "+ Nuevo partido" }).click();
    await page.getByRole("textbox", { name: "Rival" }).fill(rival);
    await page.getByRole("button", { name: "Crear y empezar" }).click();
    await page.getByTestId("partido").waitFor();
  };

  const movil = await dispositivo();
  await nuevoPartido(movil, "Atarfe");
  await sincronizarEn(movil);
  expect([...drive.values()].some((f) => f.nombre === "pizarra-datos.json")).toBe(true);

  const portatil = await dispositivo();
  await sincronizarEn(portatil);
  await portatil.goto("/#/partidos");
  await expect(portatil.getByTestId("tarjeta-partido")).toContainText("Atarfe");
  await nuevoPartido(portatil, "Loja");
  await sincronizarEn(portatil);

  await sincronizarEn(movil);
  await movil.goto("/#/partidos");
  await expect(movil.getByTestId("tarjeta-partido")).toHaveCount(2);

  // Un clip (con su vídeo) importado en el portátil llega al móvil.
  await portatil.goto("/#/clips");
  await portatil.getByLabel("Importar vídeos como clips").setInputFiles({
    name: "Gol min 3.mp4",
    mimeType: "video/mp4",
    buffer: fs.readFileSync(path.join(MEDIOS, "clip.mp4")),
  });
  await expect(portatil.getByTestId("tarjeta-clip")).toHaveCount(1);
  await sincronizarEn(portatil);
  expect([...drive.values()].some((f) => f.nombre.startsWith("clip-"))).toBe(true);
  await sincronizarEn(movil);
  await expect(movil.getByTestId("modulo-ajustes").getByRole("status").first()).toContainText(
    "1 bajados",
  );
  await movil.goto("/#/clips");
  await movil.getByRole("button", { name: "Ver Gol min 3" }).click();
  await expect(movil.getByTestId("visor-media")).toBeVisible();
  await movil.getByTestId("visor-media").getByRole("button", { name: "Cerrar" }).click();

  // Se borra en el móvil y desaparece también en el portátil.
  await movil.goto("/#/partidos");
  await movil.getByTestId("tarjeta-partido").filter({ hasText: "Atarfe" }).click();
  await movil.getByRole("button", { name: "Ficha" }).click();
  await movil.getByRole("button", { name: /Borrar partido/ }).click();
  await movil
    .getByRole("button", { name: /^Borrar/ })
    .last()
    .click();
  await expect(movil.getByTestId("tarjeta-partido")).toHaveCount(1);
  await sincronizarEn(movil);
  await sincronizarEn(portatil);
  await portatil.goto("/#/partidos");
  await expect(portatil.getByTestId("tarjeta-partido")).toHaveCount(1);
  await expect(portatil.getByTestId("tarjeta-partido")).toContainText("Loja");
});
