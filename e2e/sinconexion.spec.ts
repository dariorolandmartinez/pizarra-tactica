import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/** La app ya está guardada en el dispositivo (el programa que la sirve sin conexión manda). */
async function esperarGuardada(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}

const objetos = (page: Page) =>
  page.evaluate(() => window.Konva.stages[0]?.find(".objeto").length ?? 0);

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
  await page.reload();
  await page.getByTestId("biblioteca").waitFor();
});

test("sin conexión: tras abrirla una vez, abre, se edita con el asistente, se anima y se exporta", async ({
  page,
  context,
}) => {
  await esperarGuardada(page);
  // Lo pesado de la IA de vídeo no se descarga al instalar: solo al usarla.
  const guardados = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const k of await caches.keys()) {
      for (const r of await (await caches.open(k)).keys()) urls.push(r.url);
    }
    return urls;
  });
  expect(guardados.length).toBeGreaterThan(20);
  expect(guardados.some((u) => u.includes("/mediapipe/"))).toBe(false);

  await context.setOffline(true);
  await page.reload();
  await page.getByTestId("biblioteca").waitFor();

  // Crear un ejercicio y montarlo con el asistente, sin internet.
  await page.getByRole("button", { name: "Nuevo entrenamiento" }).click();
  await page.getByLabel("Nombre").fill("Sin conexión");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
  await page.getByRole("button", { name: "Empezar con el asistente" }).click();
  await page
    .getByLabel("Escribe o dicta lo que quieres montar")
    .fill("7 jugadores en una 2-3-1 en el medio campo y 5 presionando a pares");
  await page.getByRole("button", { name: "Entender" }).click();
  await page.getByTestId("crear-asistente").click();
  await expect.poll(() => objetos(page)).toBe(13);

  // Animar: un segundo paso y reproducir.
  await page.getByRole("button", { name: "Añadir paso" }).click();
  await page.getByRole("button", { name: "Reproducir" }).click();
  await expect(page.getByRole("button", { name: "Detener" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reproducir" })).toBeVisible({ timeout: 10_000 });

  // Exportar imagen y vídeo (el vídeo usa un trozo de la app que se carga al pulsar).
  const [imagen] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Guardar imagen" }).click(),
  ]);
  expect(imagen.suggestedFilename()).toMatch(/\.png$/);
  const [video] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar vídeo" }).click(),
  ]);
  expect(video.suggestedFilename()).toMatch(/\.(mp4|webm)$/);

  // Volver a abrirla sin conexión: el ejercicio sigue ahí.
  await page.goto("/");
  await page.reload();
  await expect(page.getByTestId("biblioteca")).toContainText("Sin conexión");
  await page.goto("/prototipo/");
  await expect(page.locator("canvas").first()).toBeVisible();
  await context.setOffline(false);
});

test("versión nueva: avisa con «Actualizar», no recarga sola y al pulsar pasa a la nueva", async ({
  page,
}) => {
  // Una copia de la web en su propio servidor, para publicar en ella una versión nueva de verdad
  // sin tocar la que usan las demás pruebas.
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "pizarra-version-"));
  fs.cpSync("out", carpeta, { recursive: true });
  const puerto = 4190;
  const servidor = spawn("node", ["scripts/servir-estatico.mjs"], {
    env: { ...process.env, CARPETA: carpeta, PUERTO: String(puerto) },
    stdio: "ignore",
  });
  try {
    const web = `http://localhost:${puerto}/`;
    await expect
      .poll(async () => (await page.request.get(web).catch(() => null))?.status() ?? 0)
      .toBe(200);
    await page.goto(web);
    await page.getByTestId("biblioteca").waitFor();
    await esperarGuardada(page);

    // Se publica una versión nueva.
    const sw = path.join(carpeta, "sw.js");
    fs.writeFileSync(
      sw,
      fs.readFileSync(sw, "utf8").replace(/const VERSION = "[^"]+"/, 'const VERSION = "nueva"'),
    );
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
    const aviso = page.getByTestId("aviso-version-nueva");
    await expect(aviso).toBeVisible({ timeout: 15_000 });
    await expect(aviso).toContainText("Hay una versión nueva");

    // «Luego» lo esconde y la página sigue igual (no se recarga sola).
    await page.evaluate(() => ((window as unknown as { marca: number }).marca = 1));
    await aviso.getByRole("button", { name: "Luego" }).click();
    await expect(aviso).toHaveCount(0);
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => (window as unknown as { marca?: number }).marca)).toBe(1);

    // Al volver a abrirla sigue esperando y avisa otra vez; «Actualizar» recarga con la nueva.
    await page.reload();
    await expect(aviso).toBeVisible({ timeout: 15_000 });
    await Promise.all([
      page.waitForEvent("load"),
      aviso.getByRole("button", { name: "Actualizar" }).click(),
    ]);
    await page.getByTestId("biblioteca").waitFor();
    await expect.poll(() => page.evaluate(() => caches.keys())).toContain("pizarra-app-nueva");
    await expect(aviso).toHaveCount(0);
  } finally {
    servidor.kill();
    fs.rmSync(carpeta, { recursive: true, force: true });
  }
});
