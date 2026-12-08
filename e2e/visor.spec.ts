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
