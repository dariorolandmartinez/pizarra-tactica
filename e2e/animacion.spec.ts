import { expect, test, type Page } from "@playwright/test";

/** De metros del campo a píxeles de la pantalla. */
async function aPantalla(page: Page, x: number, y: number) {
  return page.evaluate(
    ([x, y]) =>
      window.Konva.stages[0]!.getLayers()[1]!
        .getChildren()[0]!
        .getAbsoluteTransform()
        .point({ x: x!, y: y! }),
    [x, y],
  );
}

async function arrastrar(page: Page, desde: [number, number], hasta: [number, number]) {
  const a = await aPantalla(page, ...desde);
  const b = await aPantalla(page, ...hasta);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
}

async function tocar(page: Page, x: number, y: number) {
  const p = await aPantalla(page, x, y);
  await page.mouse.click(p.x, p.y);
}

/** Espera a que el campo esté colocado y pintado (tras abrir o recargar). */
async function campoListo(page: Page) {
  await page.waitForFunction(() => (window.Konva?.stages[0]?.find(".objeto").length ?? 0) > 0);
  let antes = "";
  for (let i = 0; i < 20; i++) {
    const ahora = JSON.stringify(await aPantalla(page, 10, 10));
    if (ahora === antes) return;
    antes = ahora;
    await page.waitForTimeout(150);
  }
}

/** El asa para curvar la carrera (en metros). */
const asa = (page: Page) =>
  page.evaluate(() => {
    const n = window.Konva.stages[0]!.findOne(".asa-carrera");
    return n ? { x: n.x(), y: n.y() } : null;
  });

/** El asa está (casi) en ese punto: al arrastrar con el ratón se redondea al píxel. */
async function asaEn(page: Page, x: number, y: number) {
  const p = await asa(page);
  expect(p).not.toBeNull();
  expect(Math.abs(p!.x - x)).toBeLessThan(0.3);
  expect(Math.abs(p!.y - y)).toBeLessThan(0.3);
}

/** Lo guardado del único ejercicio (paso 2). */
const guardado = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Record<string, Record<string, unknown>>>((res) => {
        const r = indexedDB.open("pizarra-tactica");
        r.onsuccess = () => {
          const q = r.result.transaction("pizarras").objectStore("pizarras").getAll();
          q.onsuccess = () => res(q.result[0].datos.pasos[1].posiciones);
        };
      }),
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
  await page.reload();
  await page.getByTestId("biblioteca").waitFor();
});

test("carreras curvas, retardo y duración por jugador; se guardan y el vídeo sale", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: /^(\+ Nuevo|Nuevo entrenamiento)$/ })
    .first()
    .click();
  await page.getByLabel("Nombre").fill("Desmarque y pase");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);

  // Dos jugadores; en el paso 2 los dos corren hacia delante.
  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Azul", exact: true }).click();
  await tocar(page, 20, 12);
  await paleta.getByRole("button", { name: "Rojo", exact: true }).click();
  await tocar(page, 20, 28);
  await paleta.getByRole("button", { name: "Mover" }).click();
  await page.getByRole("button", { name: "Añadir paso" }).click();
  await arrastrar(page, [20, 12], [40, 12]);
  await arrastrar(page, [20, 28], [40, 28]);

  // Curvar la carrera del azul con el botón y después arrastrando el asa.
  await tocar(page, 40, 12);
  const panel = page.getByTestId("panel-carrera");
  await expect(panel).toContainText("Carrera");
  await expect(page.getByRole("button", { name: "Curvar la carrera" })).toBeVisible();
  await asaEn(page, 30, 12);
  await page.getByRole("button", { name: "Curvar la carrera" }).click();
  await expect(page.getByRole("button", { name: "Enderezar la carrera" })).toBeVisible();
  const curvada = (await asa(page))!;
  expect(Math.abs(curvada.x - 30)).toBeLessThan(0.3);
  expect(Math.abs(Math.abs(curvada.y - 12) - 5)).toBeLessThan(0.3);
  await arrastrar(page, [curvada.x, curvada.y], [30, 4]);
  await asaEn(page, 30, 4);

  // El rojo sale 1 s más tarde y tarda 2 s: el paso dura hasta que llega.
  await tocar(page, 40, 28);
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Sale más tarde" }).click();
  await expect(panel.getByLabel("Sale: +1 s")).toBeVisible();
  await page.getByRole("button", { name: "Más lento" }).click();
  await page.getByRole("button", { name: "Más lento" }).click();
  await expect(panel.getByLabel("Tarda: 2 s")).toBeVisible();
  await expect(page.getByTestId("duracion-real")).toHaveText("(hasta 3 s)");
  await page.getByRole("button", { name: "Sale antes" }).click();
  await expect(panel.getByLabel("Sale: +0,75 s")).toBeVisible();
  await expect(page.getByTestId("duracion-real")).toHaveText("(hasta 2,75 s)");

  // Se guarda con el ejercicio.
  await page.waitForTimeout(1200);
  await expect
    .poll(async () => {
      const p = await guardado(page);
      return Object.values(p).map((o) => ({
        curva: !!o.curva,
        retardo: o.retardo ?? 0,
        duracion: o.duracion ?? null,
      }));
    })
    .toEqual([
      { curva: true, retardo: 0, duracion: null },
      { curva: false, retardo: 0.75, duracion: 2 },
    ]);

  // Reproducir (dura más por el retardo) y exportar el vídeo.
  await page.getByRole("button", { name: "Reproducir" }).click();
  await expect(page.getByRole("button", { name: "Detener" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reproducir" })).toBeVisible({ timeout: 10_000 });
  const vistoVideo = page.waitForEvent("download");
  const directo = page.getByRole("button", { name: "Exportar vídeo" });
  if (await directo.isVisible()) await directo.click();
  else {
    await page.getByRole("button", { name: "Exportar", exact: true }).click();
    await page.getByRole("menuitem", { name: "Exportar vídeo" }).click();
  }
  expect((await vistoVideo).suggestedFilename()).toMatch(/^desmarque-y-pase-.*\.(mp4|webm)$/);

  // Al volver a abrirlo sigue curvada; «Enderezar» la quita.
  await page.reload();
  await page.getByTestId("editor").waitFor();
  await campoListo(page);
  await page.getByRole("tab", { name: "Paso 2" }).click();
  await campoListo(page);
  await tocar(page, 40, 12);
  await page.getByRole("button", { name: "Enderezar la carrera" }).click();
  await expect(page.getByRole("button", { name: "Curvar la carrera" })).toBeVisible();
  await asaEn(page, 30, 12);
  // En el paso 1 no hay carrera que tocar.
  await page.getByRole("tab", { name: "Paso 1" }).click();
  await campoListo(page);
  await tocar(page, 20, 12);
  await expect(page.getByTestId("panel-seleccion")).toBeVisible();
  await expect(panel).toHaveCount(0);
});
