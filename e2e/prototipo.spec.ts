import { expect, test, type Page } from "@playwright/test";

declare global {
  interface Window {
    Konva: {
      stages: Array<{
        find: (sel: string) => unknown[];
        findOne: (sel: string) => {
          x: () => number;
          y: () => number;
          getAbsolutePosition: () => { x: number; y: number };
        };
      }>;
    };
  }
}

async function ficha(page: Page, id: string) {
  return page.evaluate((id) => {
    const n = window.Konva.stages[0]!.findOne(`#${id}`);
    return { ...n.getAbsolutePosition(), mx: n.x(), my: n.y() };
  }, id);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/prototipo/");
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
});

test("muestra 22 jugadores y el balón", async ({ page }) => {
  const n = await page.evaluate(() => window.Konva.stages[0]!.find(".ficha").length);
  expect(n).toBe(23);
});

test("arrastre táctil mueve la ficha sin scroll ni zoom de la página", async ({
  page,
  context,
}) => {
  const cdp = await context.newCDPSession(page);
  const antes = await ficha(page, "local-9");
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: antes.x, y: antes.y, id: 1 }],
  });
  for (let i = 1; i <= 20; i++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: antes.x + i * 5, y: antes.y + i * 2, id: 1 }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const despues = await ficha(page, "local-9");
  expect(despues.mx).toBeGreaterThan(antes.mx + 5);
  const pagina = await page.evaluate(() => ({
    scroll: window.scrollX + window.scrollY,
    zoom: window.visualViewport?.scale ?? 1,
  }));
  expect(pagina).toEqual({ scroll: 0, zoom: 1 });
});

test("reproducir lleva las fichas de A a B", async ({ page }) => {
  await page.getByRole("button", { name: "Ir a B" }).click();
  const enB = await ficha(page, "visitante-11");
  await page.getByRole("button", { name: "Ir a A" }).click();
  await page.getByRole("button", { name: /Reproducir/ }).click();
  await expect(page.getByRole("button", { name: /Detener/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Reproducir/ })).toBeVisible({ timeout: 6000 });
  const final = await ficha(page, "visitante-11");
  expect(final.mx).toBeCloseTo(enB.mx, 3);
  expect(final.my).toBeCloseTo(enB.my, 3);
});

test("exportar MP4 descarga un vídeo", async ({ page }) => {
  const [descarga] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Exportar MP4" }).click(),
  ]);
  expect(descarga.suggestedFilename()).toMatch(/^pizarra-prototipo-\d{8}-\d{6}\.(mp4|webm)$/);
  await expect(page.getByTestId("resultado-exportacion")).toBeVisible();
});
