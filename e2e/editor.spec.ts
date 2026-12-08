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

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
  await page.reload();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
});

test("la pizarra empieza vacía", async ({ page }) => {
  expect(await objetos(page)).toBe(0);
  await expect(page.getByTestId("boton-campo")).toContainText("Fútbol 11");
});

test("añadir jugadores y material, editar, deshacer y conservar tras recargar", async ({
  page,
  hasTouch,
}) => {
  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Azul", exact: true }).click();
  await tocar(page, 40, 30, hasTouch);
  await tocar(page, 40, 40, hasTouch);
  await paleta.getByRole("button", { name: "Material" }).click();
  await paleta.getByRole("button", { name: "Cono", exact: true }).click();
  for (const x of [60, 65, 70]) await tocar(page, x, 10, hasTouch);
  await paleta.getByRole("button", { name: "Escalera", exact: true }).click();
  await tocar(page, 70, 55, hasTouch);
  expect(await objetos(page)).toBe(6);

  await paleta.getByRole("button", { name: "Mover" }).click();
  await tocar(page, 40, 30, hasTouch);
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
});

test("dibujar una flecha de pase", async ({ page, hasTouch, context }) => {
  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Dibujo" }).click();
  await paleta.getByRole("button", { name: "Pase", exact: true }).click();
  const a = await aPantalla(page, 30, 30);
  const b = await aPantalla(page, 50, 40);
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

test("cambiar a fútbol 7 y medio campo", async ({ page }) => {
  await page.getByTestId("boton-campo").click();
  await page.getByRole("button", { name: /Fútbol 7/ }).click();
  await page.getByRole("button", { name: "Medio campo" }).click();
  await page.getByRole("button", { name: "Listo" }).click();
  await expect(page.getByTestId("boton-campo")).toContainText("Fútbol 7");
  await expect(page.getByTestId("boton-campo")).toContainText("Medio campo");
});
