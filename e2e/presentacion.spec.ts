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

/** Ejercicio con un jugador azul y, si se pide, un segundo paso en el que corre. */
async function ejercicio(page: Page, nombre: string, conPaso: boolean) {
  await page.goto("/");
  await page.getByTestId("biblioteca").waitFor();
  await page
    .getByRole("button", { name: /^(\+ Nuevo|Nuevo entrenamiento)$/ })
    .first()
    .click();
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
  await page.getByTestId("paleta").getByRole("button", { name: "Azul", exact: true }).click();
  const p = await aPantalla(page, 15, 20);
  await page.mouse.click(p.x, p.y);
  await page.getByTestId("paleta").getByRole("button", { name: "Mover" }).click();
  if (conPaso) {
    await page.getByRole("button", { name: "Añadir paso" }).click();
    await arrastrar(page, [15, 20], [30, 20]);
  }
  await page.waitForTimeout(900);
}

test("presentar una sesión: portada, ficha de cada ejercicio y su campo paso a paso", async ({
  page,
}) => {
  await ejercicio(page, "Rondo 4 contra 2", true);
  await ejercicio(page, "Partido final", false);
  await page.goto("/#/sesiones");
  await page.getByRole("button", { name: "+ Nueva sesión" }).click();
  await page.getByLabel("Título").fill("Martes · posesión");
  await page.getByLabel("Objetivo").fill("Conservar y salir tras robo");
  await page.getByRole("button", { name: "Crear sesión" }).click();
  await page.getByRole("button", { name: "+ Añadir ejercicios" }).click();
  const lista = page.getByTestId("lista-elegir-ejercicios");
  await lista.getByText("Rondo 4 contra 2").click();
  await lista.getByText("Partido final").click();
  await page.getByRole("button", { name: "Añadir 2" }).click();
  await page.getByTestId("ejercicio-sesion").first().getByLabel("Reglas").fill("Dos toques");
  await page.waitForTimeout(700);

  await page.getByRole("button", { name: "Presentar", exact: true }).click();
  const pres = page.getByTestId("presentacion");
  const indicador = page.getByTestId("paso-presentacion");
  await expect(page.getByTestId("portada-sesion")).toContainText("Martes · posesión");
  await expect(page.getByTestId("portada-sesion")).toContainText("Conservar y salir tras robo");
  await expect(page.getByTestId("portada-sesion")).toContainText("Partido final");
  await expect(indicador).toHaveText("Portada");

  // Ficha del primero, su campo paso a paso y la ficha del segundo.
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("ficha-ejercicio")).toContainText("Ejercicio 1 de 2 · 15 min");
  await expect(page.getByTestId("ficha-ejercicio")).toContainText("Dos toques");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("pantalla-texto")).toHaveCount(0);
  await expect(indicador).toHaveText("Ejercicio 1 de 2 · Paso 1 de 2");
  await page.keyboard.press("ArrowRight");
  await expect(pres).toHaveAttribute("data-moviendo", "si");
  await expect(pres).toHaveAttribute("data-moviendo", "no", { timeout: 5000 });
  await expect(indicador).toHaveText("Ejercicio 1 de 2 · Paso 2 de 2");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("ficha-ejercicio")).toContainText("Partido final");
  await expect(indicador).toHaveText("Ejercicio 2 de 2");

  // Volver desde la ficha: al último paso del ejercicio anterior.
  await page.keyboard.press("ArrowLeft");
  await expect(indicador).toHaveText("Ejercicio 1 de 2 · Paso 2 de 2");
  await expect(pres).toHaveAttribute("data-pantalla", "3");

  // Hasta el final y se queda ahí; Inicio vuelve a la portada; Esc sale a la sesión.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(indicador).toHaveText("Ejercicio 2 de 2 · Paso 1 de 1");
  await page.keyboard.press("ArrowRight");
  await expect(pres).toHaveAttribute("data-pantalla", "5");
  await page.keyboard.press("Home");
  await expect(page.getByTestId("portada-sesion")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pres).toHaveCount(0);
  await expect(page.getByTestId("pagina-sesion")).toBeVisible();

  // También desde la lista de sesiones.
  await page.getByRole("button", { name: "← Sesiones" }).click();
  await page.getByRole("button", { name: "Opciones de la sesión Martes · posesión" }).click();
  await page.getByRole("menuitem", { name: "Presentar" }).click();
  await expect(page.getByTestId("portada-sesion")).toContainText("Rondo 4 contra 2");
  await page.keyboard.press("Escape");
  await expect(pres).toHaveCount(0);
  await expect(page.getByTestId("modulo-sesiones")).toBeVisible();
});
