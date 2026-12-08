import { expect, test, type Page } from "@playwright/test";

const objetos = (page: Page) => page.evaluate(() => window.Konva.stages[0]!.find(".objeto").length);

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

async function tocar(page: Page, x: number, y: number, tactil: boolean) {
  const p = await aPantalla(page, x, y);
  if (tactil) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

async function crearEjercicio(page: Page, nombre = "Rondo 4 contra 2") {
  await page.getByRole("button", { name: "Nuevo entrenamiento" }).click();
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByLabel("Descripción").fill("Posesión y salida rápida tras robo.");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
  await page.reload();
  await page.getByTestId("biblioteca").waitFor();
});

test("la biblioteca empieza vacía y un ejercicio nuevo es de fútbol 7 y vacío", async ({
  page,
}) => {
  await expect(page.getByText("Aún no tienes ejercicios")).toBeVisible();
  await crearEjercicio(page);
  expect(await objetos(page)).toBe(0);
  await expect(page.getByTestId("boton-ficha")).toContainText("Rondo 4 contra 2");
  await page.getByRole("button", { name: "Menú" }).click();
  await expect(page.getByRole("menuitem", { name: /Fútbol 7/ })).toBeVisible();
});

test("añadir jugadores y material, editar, deshacer y conservar tras recargar", async ({
  page,
  hasTouch,
}) => {
  await crearEjercicio(page);
  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Azul", exact: true }).click();
  await tocar(page, 20, 15, hasTouch);
  await tocar(page, 20, 25, hasTouch);
  await paleta.getByRole("button", { name: "Material" }).click();
  await paleta.getByRole("button", { name: "Cono", exact: true }).click();
  for (const x of [35, 40, 45]) await tocar(page, x, 6, hasTouch);
  await paleta.getByRole("button", { name: "Escalera", exact: true }).click();
  await tocar(page, 45, 32, hasTouch);
  expect(await objetos(page)).toBe(6);

  await paleta.getByRole("button", { name: "Mover" }).click();
  await tocar(page, 20, 15, hasTouch);
  const dorsal = page.getByLabel("Dorsal");
  await expect(dorsal).toHaveValue("1");
  await dorsal.fill("9");
  await dorsal.press("Enter");
  await page.getByRole("button", { name: "Borrar" }).click();
  expect(await objetos(page)).toBe(5);
  await page.getByRole("button", { name: "Deshacer" }).click();
  expect(await objetos(page)).toBe(6);

  await page.waitForTimeout(900); // autoguardado
  await page.reload();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
  await expect.poll(() => objetos(page)).toBe(6);

  // Vuelve a la biblioteca y el ejercicio está en la lista.
  await page.getByRole("button", { name: "Mis ejercicios" }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText("Rondo 4 contra 2");
});

test("dibujar una flecha de pase", async ({ page, hasTouch, context }) => {
  await crearEjercicio(page);
  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Flechas" }).click();
  await paleta.getByRole("button", { name: "Pase", exact: true }).click();
  const a = await aPantalla(page, 15, 15);
  const b = await aPantalla(page, 35, 25);
  if (hasTouch) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: a.x, y: a.y, id: 1 }],
    });
    for (let i = 1; i <= 10; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10, id: 1 }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 10 });
    await page.mouse.up();
  }
  expect(await objetos(page)).toBe(1);
  await expect(page.getByTestId("panel-seleccion")).toBeVisible();
});

test("cambiar a fútbol 11 y medio campo", async ({ page }) => {
  await crearEjercicio(page);
  await page.getByRole("button", { name: "Menú" }).click();
  await page.getByRole("menuitem", { name: /Campo/ }).click();
  await page.getByRole("button", { name: /Fútbol 11/ }).click();
  await page.getByRole("button", { name: "Medio campo" }).click();
  await page.getByRole("button", { name: "Listo" }).click();
  await page.getByRole("button", { name: "Menú" }).click();
  await expect(page.getByRole("menuitem", { name: /Fútbol 11 · Medio campo/ })).toBeVisible();
});

test("animación por pasos: mover en el paso 2, reproducir y exportar vídeo", async ({
  page,
  hasTouch,
}) => {
  await crearEjercicio(page);
  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Azul", exact: true }).click();
  await tocar(page, 20, 20, hasTouch);
  await paleta.getByRole("button", { name: "Mover" }).click();

  await page.getByRole("button", { name: "Añadir paso" }).click();
  await expect(page.getByRole("tab", { name: "Paso 2" })).toHaveAttribute("aria-selected", "true");
  const a = await aPantalla(page, 20, 20);
  const b = await aPantalla(page, 40, 25);
  if (hasTouch) {
    await page.touchscreen.tap(a.x, a.y);
  }
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();

  // En el paso 1 sigue donde estaba.
  await page.getByRole("tab", { name: "Paso 1" }).click();
  const x1 = await page.evaluate(() =>
    (window.Konva.stages[0]!.find(".objeto")[0] as { x: () => number }).x(),
  );
  expect(x1).toBeCloseTo(20, 0);

  await page.getByRole("button", { name: "Reproducir" }).click();
  await expect(page.getByRole("button", { name: "Detener" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reproducir" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("tab", { name: "Paso 2" })).toHaveAttribute("aria-selected", "true");

  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar vídeo" }).click(),
  ]);
  expect(descarga.suggestedFilename()).toMatch(/^rondo-4-contra-2-\d{8}-\d{6}\.(mp4|webm)$/);
});
