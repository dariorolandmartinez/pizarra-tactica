import { expect, test, type BrowserContext, type Page } from "@playwright/test";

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

/** Espera a que Konva repinte (y actualice qué se puede tocar) tras cambiar de herramienta. */
const esperarRepintado = (page: Page) =>
  page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );

async function arrastrarEnCampo(
  page: Page,
  context: BrowserContext,
  hasTouch: boolean,
  puntos: ReadonlyArray<readonly [number, number]>,
) {
  const ps = [];
  for (const [x, y] of puntos) ps.push(await aPantalla(page, x, y));
  if (hasTouch) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: ps[0]!.x, y: ps[0]!.y, id: 1 }],
    });
    for (const q of ps.slice(1)) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: q.x, y: q.y, id: 1 }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(ps[0]!.x, ps[0]!.y);
    await page.mouse.down();
    for (const q of ps.slice(1)) await page.mouse.move(q.x, q.y);
    await page.mouse.up();
  }
}

/** En pantallas pequeñas Imagen y Vídeo están dentro del botón «Exportar». */
async function exportar(page: Page, que: "Guardar imagen" | "Exportar vídeo") {
  const directo = page.getByRole("button", { name: que });
  if (await directo.isVisible()) {
    await directo.click();
  } else {
    await page.getByRole("button", { name: "Exportar", exact: true }).click();
    await page.getByRole("menuitem", { name: que }).click();
  }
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
    exportar(page, "Exportar vídeo"),
  ]);
  expect(descarga.suggestedFilename()).toMatch(/^rondo-4-contra-2-\d{8}-\d{6}\.(mp4|webm)$/);
});

test("zonas y lápiz: se dibujan, se seleccionan por el borde y salen en la imagen", async ({
  page,
  hasTouch,
  context,
}) => {
  await crearEjercicio(page);
  const paleta = page.getByTestId("paleta");
  await paleta.getByRole("button", { name: "Dibujo" }).click();
  await paleta.getByRole("button", { name: "Rectángulo", exact: true }).click();
  const tramo = (a: [number, number], b: [number, number]) =>
    Array.from(
      { length: 11 },
      (_, i) => [a[0] + ((b[0] - a[0]) * i) / 10, a[1] + ((b[1] - a[1]) * i) / 10] as const,
    );
  await arrastrarEnCampo(page, context, hasTouch, tramo([8, 8], [28, 24]));
  await paleta.getByRole("button", { name: "Círculo", exact: true }).click();
  await tocar(page, 45, 20, hasTouch);
  await paleta.getByRole("button", { name: "Lápiz", exact: true }).click();
  await arrastrarEnCampo(
    page,
    context,
    hasTouch,
    Array.from({ length: 20 }, (_, i) => [34 + i * 0.8, 32 + Math.sin(i / 2) * 3] as const),
  );
  // Un jugador dentro del rectángulo se coloca sin seleccionar la zona.
  await paleta.getByRole("button", { name: "Jugadores" }).click();
  await paleta.getByRole("button", { name: "Azul", exact: true }).click();
  await tocar(page, 18, 16, hasTouch);
  expect(await objetos(page)).toBe(4);

  await paleta.getByRole("button", { name: "Mover" }).click();
  await esperarRepintado(page);
  await tocar(page, 8, 16, hasTouch);
  await page.getByRole("button", { name: /^Borde discontinuo/ }).click();
  await expect(page.getByRole("button", { name: /^Borde continuo/ })).toBeVisible();

  const [imagen] = await Promise.all([
    page.waitForEvent("download"),
    exportar(page, "Guardar imagen"),
  ]);
  expect(imagen.suggestedFilename()).toMatch(/\.png$/);
});

test("asistente: la frase coloca la salida de balón y se puede deshacer", async ({ page }) => {
  await crearEjercicio(page, "Salida contra presión");
  await page.getByRole("button", { name: "Empezar con el asistente" }).click();
  await page
    .getByLabel("Escribe o dicta lo que quieres montar")
    .fill("7 jugadores en una 2-3-1 en el medio campo y 5 presionando a pares");
  await page.getByRole("button", { name: "Entender" }).click();
  await expect(page.getByTestId("mensaje-asistente")).toHaveText(
    "He entendido: Salida de balón · Mi equipo: 6 + portero en 2-3-1 · Rival: 5 a pares · Medio campo",
  );
  await page.getByTestId("crear-asistente").click();
  // 7 + 5 jugadores y el balón.
  await expect.poll(() => objetos(page)).toBe(13);
  await page.getByRole("button", { name: "Deshacer" }).first().click();
  await expect.poll(() => objetos(page)).toBe(0);

  // Desde la paleta, con botones: rondo 4 contra 2 (6 jugadores, balón y 4 conos + zona).
  await page.getByTestId("paleta").getByRole("button", { name: "Asistente" }).click();
  await page.getByLabel("¿Qué quieres montar?").selectOption("rondo");
  await page.getByTestId("crear-asistente").click();
  await expect.poll(() => objetos(page)).toBe(12);
});

test("asistente libre: jugadores, conos, balones y comodín de una vez", async ({ page }) => {
  await crearEjercicio(page, "Rondo libre");
  await page.getByRole("button", { name: "Empezar con el asistente" }).click();
  await page
    .getByLabel("Escribe o dicta lo que quieres montar")
    .fill(
      "5 jugadores rojos sueltos, 4 conos alrededor, 3 balones en medio y uno verde que sea el comodín en el medio",
    );
  await page.getByRole("button", { name: "Entender" }).click();
  await expect(page.getByTestId("mensaje-asistente")).toContainText("He entendido: Libre");
  await expect(page.getByTestId("grupos-libres").getByRole("listitem")).toHaveCount(4);
  // Uno más de conos con el botón y a la pizarra.
  await page.getByRole("button", { name: "Uno más: conos" }).click();
  await page.getByTestId("crear-asistente").click();
  await expect.poll(() => objetos(page)).toBe(14);
});

test("espacio libre: campo sin líneas a medida", async ({ page }) => {
  await crearEjercicio(page);
  await page.getByRole("button", { name: "Menú" }).click();
  await page.getByRole("menuitem", { name: /Campo/ }).click();
  await page.getByRole("button", { name: /Espacio libre/ }).click();
  await page.getByRole("button", { name: "Listo" }).click();
  await page.getByRole("button", { name: "Menú" }).click();
  await expect(page.getByRole("menuitem", { name: /Espacio libre · 40 × 30 m/ })).toBeVisible();
});

test("menú de la suite: secciones y vuelta a la pizarra", async ({ page }) => {
  const abrirMenu = async () => {
    const boton = page.getByRole("button", { name: "Abrir menú" });
    if (await boton.isVisible()) await boton.click();
  };
  await abrirMenu();
  await page.getByRole("link", { name: /Partidos y estadísticas/ }).click();
  await expect(page.getByTestId("modulo-partidos")).toBeVisible();
  await expect(page).toHaveURL(/#\/partidos$/);
  await abrirMenu();
  await page.getByRole("link", { name: /Clips y patrones/ }).click();
  await expect(page.getByTestId("modulo-clips")).toBeVisible();
  await expect(page.getByRole("button", { name: "Nueva carpeta" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Planificador/ })).toHaveCount(0);
  await abrirMenu();
  await page.getByRole("link", { name: /Pizarra táctica/ }).click();
  await expect(page.getByTestId("biblioteca")).toBeVisible();
  // El editor sigue a pantalla completa, sin menú.
  await crearEjercicio(page, "Sin menú");
  await expect(page.getByTestId("suite")).toHaveCount(0);
});

test("partidos: etiquetar en directo con la botonera, estadísticas, buscador y jugadores", async ({
  page,
}) => {
  await page.goto("/#/partidos");
  await page.getByTestId("modulo-partidos").waitFor();
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Maracena");
  await page.getByLabel("7 inicial (dorsales)").fill("1 4 5 8 10 11 9");
  await page.getByLabel("Suplentes (dorsales)").fill("2 3");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  await expect(page.getByRole("heading", { name: "vs Maracena" })).toBeVisible();

  await page.getByRole("button", { name: "En directo" }).click();
  await page.getByRole("button", { name: "Empezar la parte" }).click();
  const ultima = page.getByTestId("ultima-jugada");

  await page.getByRole("button", { name: /^Pérdida/ }).click();
  await ultima.getByRole("button", { name: "Campo propio" }).click();
  await ultima
    .getByRole("group", { name: "Dorsal" })
    .getByRole("button", { name: "4", exact: true })
    .click();
  await expect(ultima).toContainText("Pérdida · campo propio · #4");

  await page.getByRole("button", { name: /^Recuperación/ }).click();
  await ultima.getByRole("button", { name: "Campo rival" }).click();
  await page.getByRole("button", { name: /^Gol(?! rival)/ }).click();
  await ultima
    .getByRole("group", { name: "Dorsal" })
    .getByRole("button", { name: "9", exact: true })
    .click();
  await page.getByRole("button", { name: /^Córner en contra/ }).click();
  await expect(page.getByTestId("marcador")).toHaveText("1–0");
  // Cambio: sale el 5, entra el 2.
  await page.getByRole("button", { name: /^Cambio/ }).click();
  await ultima
    .getByRole("group", { name: "Sale" })
    .getByRole("button", { name: "5", exact: true })
    .click();
  await ultima
    .getByRole("group", { name: "Entra" })
    .getByRole("button", { name: "2", exact: true })
    .click();
  await expect(ultima).toContainText("sale el 5 · entra el 2");

  await page.getByRole("tab", { name: "Estadísticas" }).click();
  const est = page.getByTestId("estadisticas");
  await expect(est.getByRole("row", { name: /^Goles/ })).toContainText("1–0");
  await expect(est.getByRole("row", { name: /^Pérdidas/ })).toContainText("1 (1 / 0)");
  await expect(est.getByTestId("por-jugador")).toContainText("#9");

  await page.getByRole("tab", { name: /Jugadas/ }).click();
  await page.getByLabel("Buscar jugadas").fill("pérdidas en campo propio");
  await expect(page.getByTestId("cuenta-jugadas")).toContainText("1 jugada");

  // Sigue guardado al volver, y aparece en Jugadores.
  await page.goto("/#/jugadores");
  await expect(page.getByTestId("tabla-jugadores")).toContainText("#4");
  await expect(page.getByTestId("tabla-minutos")).toContainText("#1");
  await expect(page.getByTestId("tabla-jugadores")).toContainText("#9");
  await page.goto("/#/partidos");
  await expect(page.getByTestId("tarjeta-partido")).toContainText("1–0");
});

test("analista IA: preguntas, informe y ejercicio recomendado en la pizarra", async ({ page }) => {
  await page.goto("/#/partidos");
  await page.getByRole("button", { name: "+ Nuevo partido" }).click();
  await page.getByRole("textbox", { name: "Rival" }).fill("Maracena");
  await page.getByLabel("7 inicial (dorsales)").fill("1 4 5 8 10 11 9");
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("partido").waitFor();
  await page.getByRole("button", { name: "En directo" }).click();
  await page.getByRole("button", { name: "Empezar la parte" }).click();
  const ultima = page.getByTestId("ultima-jugada");
  for (const dorsal of ["4", "4", "4", "5"]) {
    await page.getByRole("button", { name: /^Pérdida/ }).click();
    await ultima.getByRole("button", { name: "Campo propio" }).click();
    await ultima
      .getByRole("group", { name: "Dorsal" })
      .getByRole("button", { name: dorsal, exact: true })
      .click();
  }
  await page.getByRole("button", { name: /^Gol(?! rival)/ }).click();
  await ultima
    .getByRole("group", { name: "Dorsal" })
    .getByRole("button", { name: "9", exact: true })
    .click();

  await page.getByRole("tab", { name: "Estadísticas" }).click();
  const analista = page.getByTestId("analista");
  await analista.getByLabel("Pregunta al analista").fill("¿Quién pierde más balones?");
  await analista.getByRole("button", { name: "Preguntar", exact: true }).click();
  await expect(page.getByTestId("respuesta-analista").last()).toContainText(
    "El que más pérdidas: #4 con 3.",
  );
  await analista.getByLabel("Pregunta al analista").fill("¿Cuántas pérdidas en campo propio?");
  await analista.getByRole("button", { name: "Preguntar", exact: true }).click();
  await expect(page.getByTestId("respuesta-analista").last()).toContainText(
    "hay 4 pérdidas en campo propio",
  );

  await analista.getByRole("button", { name: "Hazme el informe del partido" }).first().click();
  const informe = page.getByTestId("informe").last();
  await expect(informe).toContainText("Victoria 1–0");
  await expect(informe).toContainText("Salida de balón");
  await informe.getByRole("button", { name: "Crear en la pizarra" }).first().click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => (window.Konva?.stages[0]?.find(".objeto").length ?? 0) > 5);

  // Ya no hay sección «Analista IA» en el menú: va dentro de cada partido.
  await page.goto("/#/partidos");
  await expect(page.getByRole("link", { name: /Analista IA/ })).toHaveCount(0);
});
