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

/** Lo guardado del único ejercicio. */
const guardado = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{
        elementos: { id: string; x: number; y: number }[];
        flechas: { desdeId?: string; hastaId?: string }[];
      }>((res) => {
        const r = indexedDB.open("pizarra-tactica");
        r.onsuccess = () => {
          const q = r.result.transaction("pizarras").objectStore("pizarras").getAll();
          q.onsuccess = () => res(q.result[0].datos);
        };
      }),
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
  await page.reload();
  await page.getByTestId("biblioteca").waitFor();
});

test("una flecha de pase se pega a los dos jugadores, los sigue y se puede soltar", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: /^(\+ Nuevo|Nuevo entrenamiento)$/ })
    .first()
    .click();
  await page.getByLabel("Nombre").fill("Pase pegado");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);

  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Azul", exact: true }).click();
  await tocar(page, 20, 12);
  await paleta.getByRole("button", { name: "Rojo", exact: true }).click();
  await tocar(page, 40, 28);

  // Pase del azul al rojo: empieza y acaba encima de ellos.
  await paleta.getByRole("button", { name: "Flechas" }).click();
  await paleta.getByRole("button", { name: "Pase", exact: true }).click();
  await arrastrar(page, [20, 12], [40, 28]);
  await expect(page.getByRole("button", { name: "Pegada a jugadores: soltar" })).toBeVisible();
  await page.waitForTimeout(900);
  const d1 = await guardado(page);
  const [azul, rojo] = d1.elementos;
  expect(d1.flechas[0]).toMatchObject({ desdeId: azul!.id, hastaId: rojo!.id });

  // Se mueve el rojo: la flecha sigue pegada (se pinta hacia donde está ahora).
  await paleta.getByRole("button", { name: "Mover" }).click();
  await page.keyboard.press("Escape"); // sin la flecha seleccionada (sus asas tapan al jugador)
  await arrastrar(page, [40, 28], [40, 40]);
  await page.waitForTimeout(900);
  const d2 = await guardado(page);
  expect(d2.elementos[1]!.y).toBeGreaterThan(36);
  expect(d2.flechas[0]).toMatchObject({ desdeId: azul!.id, hastaId: rojo!.id });

  // Tocando la flecha (por su mitad, ya hacia la nueva posición) se puede soltar.
  await tocar(page, 30, 26);
  await page.getByRole("button", { name: "Pegada a jugadores: soltar" }).click();
  await page.waitForTimeout(900);
  const d3 = await guardado(page);
  expect(d3.flechas[0]!.desdeId).toBeUndefined();
  expect(d3.flechas[0]!.hastaId).toBeUndefined();

  // Una flecha dibujada en el césped no se pega a nada.
  await paleta.getByRole("button", { name: "Flechas" }).click();
  await paleta.getByRole("button", { name: "Desmarque", exact: true }).click();
  await arrastrar(page, [10, 35], [25, 40]);
  await page.waitForTimeout(900);
  const d4 = await guardado(page);
  expect(d4.flechas[1]!.desdeId).toBeUndefined();
});
