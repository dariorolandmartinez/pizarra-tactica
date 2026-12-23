import { expect, test, type Page } from "@playwright/test";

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

/** En pantallas grandes hay botón «Presentar»; en el móvil está en el menú ⋯. */
async function presentar(page: Page) {
  const boton = page.getByRole("button", { name: "Presentar", exact: true });
  if (await boton.isVisible()) await boton.click();
  else {
    await page.getByRole("button", { name: "Menú" }).click();
    await page.getByRole("menuitem", { name: "Presentar (pantalla completa)" }).click();
  }
  await expect(page.getByTestId("presentacion")).toBeVisible();
}

/** Los controles se esconden solos: mover el ratón los enseña. */
async function controles(page: Page) {
  await page.mouse.move(30, 30);
  await page.mouse.move(40, 40);
}

const imagen = (page: Page) =>
  page.evaluate(() =>
    document.querySelector<HTMLCanvasElement>("[data-testid=presentacion] canvas")!.toDataURL(),
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
  await page.reload();
  await page.getByTestId("biblioteca").waitFor();
});

test("presentar paso a paso: avanzar, volver, repetir, todo seguido, velocidad y salir", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: /^(\+ Nuevo|Nuevo entrenamiento)$/ })
    .first()
    .click();
  await page.getByLabel("Nombre").fill("Salida por banda");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Azul", exact: true }).click();
  const p = await aPantalla(page, 15, 20);
  await page.mouse.click(p.x, p.y);
  await paleta.getByRole("button", { name: "Mover" }).click();
  await page.getByRole("button", { name: "Añadir paso" }).click();
  await arrastrar(page, [15, 20], [30, 20]);
  await page.getByRole("button", { name: "Añadir paso" }).click();
  await arrastrar(page, [30, 20], [45, 20]);

  await presentar(page);
  const pres = page.getByTestId("presentacion");
  await expect(page.getByTestId("paso-presentacion")).toHaveText("Paso 1 de 3");
  await expect(pres).toHaveAttribute("data-paso", "1");
  const antes = await imagen(page);

  // Avanzar: se anima y se queda quieto en el paso 2.
  await page.keyboard.press("ArrowRight");
  await expect(pres).toHaveAttribute("data-moviendo", "si");
  await expect(pres).toHaveAttribute("data-moviendo", "no", { timeout: 5000 });
  await expect(pres).toHaveAttribute("data-paso", "2");
  expect(await imagen(page)).not.toBe(antes);

  // Más lento: el mismo movimiento (1,5 s) tarda el doble.
  await controles(page);
  await page.getByRole("button", { name: /^Velocidad: Normal/ }).click();
  await expect(page.getByRole("button", { name: /^Velocidad: Lenta/ })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(2000);
  await expect(pres).toHaveAttribute("data-moviendo", "si");
  await expect(pres).toHaveAttribute("data-moviendo", "no", { timeout: 5000 });
  await expect(pres).toHaveAttribute("data-paso", "3");
  // En el último paso, avanzar no hace nada.
  await page.keyboard.press("ArrowRight");
  await expect(pres).toHaveAttribute("data-moviendo", "no");

  // Volver: salta al paso anterior sin animar.
  await page.keyboard.press("ArrowLeft");
  await expect(pres).toHaveAttribute("data-paso", "2");
  await expect(pres).toHaveAttribute("data-moviendo", "no");

  // Repetir el movimiento hasta el paso 2 y «todo seguido» hasta el final.
  await controles(page);
  await page.getByRole("button", { name: "Repetir el movimiento" }).click();
  await expect(pres).toHaveAttribute("data-moviendo", "si");
  await page.keyboard.press("p");
  await expect(pres).toHaveAttribute("data-moviendo", "no", { timeout: 10_000 });
  await expect(pres).toHaveAttribute("data-paso", "3");

  // Tocar la pantalla: izquierda vuelve, derecha avanza.
  const caja = (await pres.boundingBox())!;
  await page.mouse.click(caja.x + caja.width * 0.1, caja.y + caja.height / 2);
  await expect(pres).toHaveAttribute("data-paso", "2");
  await page.mouse.click(caja.x + caja.width * 0.8, caja.y + caja.height / 2);
  await expect(pres).toHaveAttribute("data-moviendo", "si");

  // Las teclas no llegan al editor de debajo; Esc sale y seguimos en el ejercicio.
  await page.keyboard.press("Escape");
  await expect(pres).toHaveCount(0);
  await expect(page.getByTestId("editor")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Paso 3" })).toBeVisible();

  // El botón «atrás» también sale de la presentación sin salir del ejercicio.
  await presentar(page);
  await page.goBack();
  await expect(pres).toHaveCount(0);
  await expect(page.getByTestId("editor")).toBeVisible();

  // Desde Mis ejercicios, con la velocidad que elegí la última vez; ✕ para salir.
  await page.getByRole("button", { name: "Mis ejercicios" }).click();
  await page.getByTestId("biblioteca").waitFor();
  await page.getByRole("button", { name: "Opciones de Salida por banda" }).click();
  await page.getByRole("menuitem", { name: "Presentar" }).click();
  await expect(pres).toBeVisible();
  await expect(page.getByTestId("paso-presentacion")).toHaveText("Paso 1 de 3");
  await controles(page);
  await expect(page.getByRole("button", { name: /^Velocidad: Lenta/ })).toBeVisible();
  await page.getByRole("button", { name: "Salir de la presentación" }).click();
  await expect(pres).toHaveCount(0);
  await expect(page.getByTestId("biblioteca")).toBeVisible();
});
