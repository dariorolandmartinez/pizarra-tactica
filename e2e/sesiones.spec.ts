import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/** Crea un ejercicio con el asistente (modo libre) y vuelve a Mis ejercicios. */
async function ejercicioConAsistente(page: Page, nombre: string, frase: string, fichas: number) {
  await page.goto("/");
  await page
    .getByRole("button", { name: /^(\+ Nuevo|Nuevo entrenamiento)$/ })
    .first()
    .click();
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
  await page.getByRole("button", { name: "Empezar con el asistente" }).click();
  await page.getByLabel("Escribe o dicta lo que quieres montar").fill(frase);
  await page.getByRole("button", { name: "Entender" }).click();
  await page.getByTestId("crear-asistente").click();
  await expect
    .poll(() => page.evaluate(() => window.Konva.stages[0]?.find(".objeto").length ?? 0))
    .toBe(fichas);
  // Que se guarde antes de salir.
  await page.waitForTimeout(900);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
  await page.reload();
  await page.getByTestId("biblioteca").waitFor();
});

test("sesión de entrenamiento: ejercicios con minutos, material, reglas, reordenar, total y PDF", async ({
  page,
}) => {
  await ejercicioConAsistente(
    page,
    "Rondo 5 contra 2",
    "5 jugadores rojos sueltos, 4 conos alrededor y 2 balones en medio",
    11,
  );
  await ejercicioConAsistente(
    page,
    "Partido con miniporterías",
    "6 jugadores azules sueltos, 8 conos alrededor y 2 mini porterías enfrentadas",
    16,
  );

  // Nueva sesión desde el menú.
  await page.goto("/");
  await page.getByRole("link", { name: "Sesiones" }).first().click();
  await page.getByTestId("modulo-sesiones").waitFor();
  await page.getByRole("button", { name: "+ Nueva sesión" }).click();
  await page.getByLabel("Título").fill("Martes · posesión");
  await page.getByLabel("Equipo").fill("Alevín A");
  await page.getByLabel("Jugadores").fill("12");
  await page.getByLabel("Objetivo").fill("Conservar el balón y salir tras robo");
  await page.getByRole("button", { name: "Crear sesión" }).click();
  await page.getByTestId("pagina-sesion").waitFor();

  // Añadir los dos ejercicios (en el orden en que se marcan).
  await page.getByRole("button", { name: "+ Añadir ejercicios" }).click();
  const lista = page.getByTestId("lista-elegir-ejercicios");
  await lista.getByText("Rondo 5 contra 2").click();
  await lista.getByText("Partido con miniporterías").click();
  await page.getByRole("button", { name: "Añadir 2" }).click();
  const tarjetas = page.getByTestId("ejercicio-sesion");
  await expect(tarjetas).toHaveCount(2);
  await expect(tarjetas.first()).toContainText("Rondo 5 contra 2");
  await expect(page.getByTestId("tiempo-total")).toHaveText("30 min");
  // Material de cada ejercicio sacado de su dibujo, y el de la sesión = lo máximo de cada cosa.
  await expect(tarjetas.first().getByLabel("Material")).toHaveValue(
    "5 petos rojos, 2 balones, 4 conos",
  );
  await expect(page.getByTestId("material-necesario")).toContainText(
    "6 petos azules, 5 petos rojos, 2 balones, 8 conos, 2 mini porterías",
  );

  // Minutos, reglas y consignas; reordenar.
  await page.getByLabel("Minutos de Partido con miniporterías").fill("25");
  await expect(page.getByTestId("tiempo-total")).toHaveText("40 min");
  await tarjetas.first().getByLabel("Reglas").fill("Dos toques");
  await tarjetas.first().getByLabel("Consignas").fill("Perfilarse antes de recibir");
  await page.getByRole("button", { name: "Bajar Rondo 5 contra 2" }).click();
  await expect(tarjetas.first()).toContainText("Partido con miniporterías");
  await expect(tarjetas.nth(1).getByLabel("Reglas")).toHaveValue("Dos toques");

  // Se guarda: al recargar sigue igual.
  await page.waitForTimeout(800);
  await page.reload();
  await page.getByTestId("pagina-sesion").waitFor();
  await expect(tarjetas.first()).toContainText("Partido con miniporterías");
  await expect(tarjetas.nth(1).getByLabel("Consignas")).toHaveValue("Perfilarse antes de recibir");
  await expect(page.getByTestId("tiempo-total")).toHaveText("40 min");

  // PDF con el dibujo de cada ejercicio.
  const descarga = page.waitForEvent("download");
  await page.getByRole("button", { name: "PDF para imprimir o WhatsApp" }).click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toBe("sesion-martes-posesion.pdf");
  const ruta = test.info().outputPath("sesion.pdf");
  await archivo.saveAs(ruta);
  const pdf = fs.readFileSync(ruta).toString("latin1");
  expect(pdf.startsWith("%PDF-1.4")).toBe(true);
  expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
  expect((pdf.match(/\/Subtype \/Image/g) ?? []).length).toBe(2);
  expect(pdf).toContain("Alev\\355n A");
  expect(pdf).toContain("Dos toques");
  await expect(page.getByRole("status")).toContainText("PDF guardado");

  // En la lista: la tarjeta con lo esencial; duplicar y borrar.
  await page.getByRole("button", { name: "← Sesiones" }).click();
  const sesiones = page.getByTestId("tarjeta-sesion");
  await expect(sesiones).toHaveCount(1);
  await expect(sesiones).toContainText("2 ejercicios · 40 min");
  await page.getByRole("button", { name: "Opciones de la sesión Martes · posesión" }).click();
  await page.getByRole("menuitem", { name: "Duplicar" }).click();
  await expect(sesiones).toHaveCount(2);
  await page
    .getByRole("button", { name: "Opciones de la sesión Martes · posesión (copia)" })
    .click();
  await page.getByRole("menuitem", { name: "Borrar" }).click();
  await page.getByRole("button", { name: "Borrar", exact: true }).click();
  await expect(sesiones).toHaveCount(1);

  // Borrar un ejercicio de la pizarra no rompe la sesión.
  await page.goto("/");
  await page.getByRole("button", { name: "Opciones de Rondo 5 contra 2" }).click();
  await page.getByRole("menuitem", { name: "Borrar" }).click();
  await page.getByRole("button", { name: "Borrar", exact: true }).click();
  await page.goto("/#/sesiones");
  await sesiones.first().getByRole("button").first().click();
  await expect(tarjetas.nth(1)).toContainText("(ejercicio borrado)");
  await expect(page.getByTestId("material-necesario")).not.toContainText("petos rojos");
});
