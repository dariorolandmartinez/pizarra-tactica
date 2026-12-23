import { expect, test, type Page } from "@playwright/test";

const capasEnCampo = (page: Page) =>
  page.evaluate(() => window.Konva.stages[0]!.find(".capas-tacticas").length);

/** Capas guardadas con el ejercicio (en IndexedDB). */
const guardadas = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((res) => {
        const r = indexedDB.open("pizarra-tactica");
        r.onsuccess = () => {
          const q = r.result.transaction("pizarras").objectStore("pizarras").getAll();
          q.onsuccess = () => res(q.result[0]?.datos?.capas ?? null);
          q.onerror = () => res(null);
        };
        r.onerror = () => res(null);
      }),
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
  await page.reload();
  await page.getByTestId("biblioteca").waitFor();
});

test("capas tácticas: encender, deshacer, guardar, imagen y presentación", async ({ page }) => {
  await page
    .getByRole("button", { name: /^(\+ Nuevo|Nuevo entrenamiento)$/ })
    .first()
    .click();
  await page.getByLabel("Nombre").fill("Presión a pares");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
  await page.getByRole("button", { name: "Empezar con el asistente" }).click();
  await page
    .getByLabel("Escribe o dicta lo que quieres montar")
    .fill("7 jugadores en 2-3-1 en medio campo y 5 presionando a pares");
  await page.getByRole("button", { name: "Entender" }).click();
  await page.getByTestId("crear-asistente").click();

  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Capas" }).click();
  for (const nombre of ["Bloque", "Último defensor", "Carriles", "Espacios"]) {
    const boton = paleta.getByRole("button", { name: nombre, exact: true });
    await expect(boton).toHaveAttribute("aria-pressed", "false");
    await boton.click();
    await expect(boton).toHaveAttribute("aria-pressed", "true");
  }
  await expect.poll(() => capasEnCampo(page)).toBe(1);

  // Se deshace como cualquier cambio.
  await page.getByRole("button", { name: "Deshacer" }).first().click();
  await expect(paleta.getByRole("button", { name: "Espacios", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect
    .poll(() => guardadas(page), { timeout: 5000 })
    .toEqual({ bloque: true, ultimoDefensor: true, carriles: true });

  // Siguen al volver a abrir el ejercicio.
  await page.reload();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
  await expect.poll(() => capasEnCampo(page)).toBe(1);

  // Salen en la imagen y al presentar (mismo pintor que el vídeo).
  const descarga = page.waitForEvent("download");
  const imagen = page.getByRole("button", { name: "Guardar imagen" });
  if (await imagen.isVisible()) await imagen.click();
  else {
    await page.getByRole("button", { name: "Exportar", exact: true }).click();
    await page.getByRole("menuitem", { name: "Guardar imagen" }).click();
  }
  expect((await descarga).suggestedFilename()).toMatch(/\.png$/);
  const presentar = page.getByRole("button", { name: "Presentar", exact: true });
  if (await presentar.isVisible()) await presentar.click();
  else {
    await page.getByRole("button", { name: "Menú" }).click();
    await page.getByRole("menuitem", { name: "Presentar (pantalla completa)" }).click();
  }
  await expect(page.getByTestId("presentacion")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("presentacion")).toHaveCount(0);

  // Apagadas todas, no queda nada en el campo.
  await paleta.getByRole("button", { name: "Capas" }).click();
  for (const nombre of ["Bloque", "Último defensor", "Carriles"]) {
    await paleta.getByRole("button", { name: nombre, exact: true }).click();
  }
  await expect.poll(() => capasEnCampo(page)).toBe(0);
  await expect.poll(() => guardadas(page), { timeout: 5000 }).toBeNull();
});
