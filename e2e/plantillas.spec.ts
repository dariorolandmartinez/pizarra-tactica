import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const objetos = (page: Page) =>
  page.evaluate(() => window.Konva.stages[0]?.find(".objeto").length ?? 0);

async function nuevoEjercicio(page: Page, nombre: string) {
  await page.goto("/");
  await page
    .getByRole("button", { name: /^(\+ Nuevo|Nuevo entrenamiento)$/ })
    .first()
    .click();
  await page.getByLabel("Nombre").fill(nombre);
  await page.getByRole("button", { name: "Crear y empezar" }).click();
  await page.getByTestId("editor").waitFor();
  await page.waitForFunction(() => window.Konva?.stages.length > 0);
}

async function menuEditor(page: Page, opcion: string | RegExp) {
  await page.getByRole("button", { name: "Menú" }).click();
  await page.getByRole("menuitem", { name: opcion }).click();
}

test.describe("con la app recién abierta", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => indexedDB.deleteDatabase("pizarra-tactica"));
    await page.reload();
    await page.getByTestId("biblioteca").waitFor();
  });

  test("plantillas: guardar un sistema y una jugada, añadir el sistema a otro ejercicio y crear desde la jugada", async ({
    page,
  }) => {
    await nuevoEjercicio(page, "Salida 2-3-1");
    await page.getByRole("button", { name: "Empezar con el asistente" }).click();
    await page
      .getByLabel("Escribe o dicta lo que quieres montar")
      .fill("7 jugadores en una 2-3-1 en el medio campo y 5 presionando a pares");
    await page.getByRole("button", { name: "Entender" }).click();
    await page.getByTestId("crear-asistente").click();
    await expect.poll(() => objetos(page)).toBe(13);
    await page.getByRole("button", { name: "Añadir paso" }).click();

    // Sistema (la colocación) y jugada (el ejercicio entero).
    await menuEditor(page, "Guardar como plantilla…");
    let dialogo = page.getByTestId("dialogo-guardar-plantilla");
    await dialogo.getByLabel("Nombre").fill("Mi 2-3-1");
    await dialogo.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("Sistema «Mi 2-3-1» guardado en Plantillas")).toBeVisible();
    await menuEditor(page, "Guardar como plantilla…");
    dialogo = page.getByTestId("dialogo-guardar-plantilla");
    await dialogo.getByLabel("Nombre").fill("Salida contra presión");
    await dialogo.getByRole("radio", { name: /Jugada/ }).click();
    await dialogo.getByRole("button", { name: "Guardar" }).click();
    await expect(
      page.getByText("Jugada «Salida contra presión» guardado en Plantillas"),
    ).toBeVisible();

    // Otro ejercicio (fútbol 7 vacío): añadir el sistema, de una vez y se deshace entero.
    await nuevoEjercicio(page, "Rondo");
    await menuEditor(page, "Añadir un sistema…");
    await page
      .getByTestId("lista-sistemas")
      .getByRole("button", { name: "Añadir Mi 2-3-1" })
      .click();
    await expect.poll(() => objetos(page)).toBe(13);
    await page.getByRole("button", { name: "Deshacer" }).first().click();
    await expect.poll(() => objetos(page)).toBe(0);

    // En Mis ejercicios → Plantillas: crear un ejercicio desde la jugada (con sus 2 pasos).
    await page.goto("/");
    await page.getByRole("tab", { name: /Plantillas/ }).click();
    const tarjetas = page.getByTestId("tarjeta-plantilla");
    await expect(tarjetas).toHaveCount(2);
    await tarjetas
      .filter({ hasText: "Salida contra presión" })
      .getByRole("button", { name: "Crear ejercicio" })
      .click();
    await page.getByTestId("editor").waitFor();
    await page.waitForFunction(() => window.Konva?.stages.length > 0);
    await expect.poll(() => objetos(page)).toBe(13);
    await expect(page.getByRole("tab", { name: "Paso 2" })).toBeVisible();

    // Renombrar y borrar una plantilla.
    await page.goto("/");
    await page.getByRole("tab", { name: /Plantillas/ }).click();
    await page.getByRole("button", { name: "Opciones de la plantilla Mi 2-3-1" }).click();
    await page.getByRole("menuitem", { name: "Renombrar" }).click();
    await page.getByLabel("Nombre").fill("2-3-1 base");
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(tarjetas.filter({ hasText: "2-3-1 base" })).toHaveCount(1);
    await page.getByRole("button", { name: "Opciones de la plantilla 2-3-1 base" }).click();
    await page.getByRole("menuitem", { name: "Borrar" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Borrar", exact: true }).click();
    await expect(tarjetas).toHaveCount(1);
  });

  test("ejercicio suelto: exportar a archivo e importarlo sin pisar el mío", async ({ page }) => {
    await nuevoEjercicio(page, "Rondo 4 contra 2");
    await page.getByRole("button", { name: "Empezar con el asistente" }).click();
    await page.getByLabel("¿Qué quieres montar?").selectOption("rondo");
    await page.getByTestId("crear-asistente").click();
    await expect.poll(() => objetos(page)).toBeGreaterThan(5);
    await page.goto("/");
    const tarjeta = page.getByRole("article").filter({ hasText: "Rondo 4 contra 2" });
    await tarjeta
      .getByRole("button", { name: /opciones|Más/i })
      .first()
      .click();
    const [descarga] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("menuitem", { name: "Exportar a archivo" }).click(),
    ]);
    expect(descarga.suggestedFilename()).toBe("rondo-4-contra-2.pizarra");
    const ruta = test.info().outputPath("rondo.pizarra");
    await descarga.saveAs(ruta);
    const contenido = fs.readFileSync(ruta);
    expect(JSON.parse(contenido.toString()).tipo).toBe("pizarra-tactica-ejercicio");

    // Importarlo: entra como uno nuevo y el original sigue igual.
    await page.getByLabel("Importar ejercicio de un archivo").setInputFiles({
      name: "rondo.pizarra",
      mimeType: "application/octet-stream",
      buffer: contenido,
    });
    await expect(page.getByRole("status")).toContainText(
      "Importado como ejercicio nuevo: «Rondo 4 contra 2 (importado)»",
    );
    await expect(page.getByRole("article")).toHaveCount(2);
    await expect(page.getByTestId("biblioteca")).toContainText("Rondo 4 contra 2 (importado)");

    // Un archivo que no es un ejercicio no se importa.
    await page.getByLabel("Importar ejercicio de un archivo").setInputFiles({
      name: "otra-cosa.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"hola": 1}'),
    });
    await expect(page.getByText("Ese archivo no es un ejercicio de esta app.")).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(2);
  });
});

for (const version of [7, 8] as const) {
  test(`tus datos de una versión anterior (base v${version}) siguen ahí al abrir la nueva`, async ({
    page,
  }) => {
    await crearBaseAntigua(page, version);
    await comprobarQueSigueTodo(page, version);
  });
}

/** Una base de datos como la de una versión publicada, sin que la app nueva la haya abierto. */
async function crearBaseAntigua(page: Page, version: 7 | 8) {
  await page.goto("/manifest.webmanifest");
  await page.evaluate(async (version) => {
    await new Promise<void>((res) => {
      const r = indexedDB.deleteDatabase("pizarra-tactica");
      r.onsuccess = r.onerror = r.onblocked = () => res();
    });
    const tablas: Record<string, { clave: string; indices: string[] }> = {
      pizarras: { clave: "id", indices: ["modificada", "tipo"] },
      miniaturas: { clave: "id", indices: [] },
      ajustes: { clave: "clave", indices: [] },
      carpetas: { clave: "id", indices: ["creada"] },
      clips: { clave: "id", indices: ["carpetaId", "creado", "partidoId"] },
      videosClip: { clave: "id", indices: [] },
      miniaturasClip: { clave: "id", indices: [] },
      partidos: { clave: "id", indices: ["fecha"] },
      eventos: { clave: "id", indices: ["partidoId"] },
      analisis: { clave: "id", indices: ["partidoId", "creado"] },
      videosJugada: { clave: "id", indices: ["partidoId"] },
      vision: { clave: "id", indices: ["partidoId"] },
    };
    if (version >= 8) tablas.plantillas = { clave: "id", indices: ["tipo", "actualizado"] };
    const bd = await new Promise<IDBDatabase>((res, rej) => {
      // Dexie guarda la versión 7 como 70.
      const r = indexedDB.open("pizarra-tactica", version * 10);
      r.onupgradeneeded = () => {
        for (const [nombre, t] of Object.entries(tablas)) {
          const almacen = r.result.createObjectStore(nombre, { keyPath: t.clave });
          for (const i of t.indices) almacen.createIndex(i, i);
        }
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const ahora = Date.now();
    const poner = (tabla: string, fila: unknown) =>
      new Promise<void>((res, rej) => {
        const tx = bd.transaction(tabla, "readwrite");
        tx.objectStore(tabla).put(fila);
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
    await poner("pizarras", {
      id: "viejo",
      modificada: ahora,
      creada: ahora,
      tipo: "entrenamiento",
      datos: {
        schemaVersion: 2,
        id: "viejo",
        nombre: "Ejercicio de antes",
        tipo: "entrenamiento",
        descripcion: "",
        campo: { tipo: "f7", largo: 60, ancho: 40 },
        vista: "completo",
        orientacion: "auto",
        elementos: [
          { id: "a", tipo: "jugador", x: 10, y: 10, rotacion: 0, escala: 1, color: "#dc2626" },
        ],
        flechas: [],
        textos: [],
        zonas: [],
        dibujos: [],
        pasos: [{ id: "p", duracion: 1.5, posiciones: {} }],
      },
    });
    await poner("partidos", {
      id: "p1",
      rival: "Atarfe",
      fecha: ahora,
      campo: "f7",
      colorPropio: "#dc2626",
      colorRival: "#1d4ed8",
      convocatoria: [],
      duracionParte: [null, null],
      creado: ahora,
    });
    await poner("eventos", { id: "e1", partidoId: "p1", parte: 1, t: 10, tipo: "gol" });
    await poner("carpetas", { id: "c1", nombre: "Mi carpeta", creada: ahora });
    await poner("clips", {
      id: "k1",
      nombre: "Golazo",
      carpetaId: "c1",
      creado: ahora,
      duracion: 5,
      ancho: 0,
      alto: 0,
      origen: { archivo: "x.mp4", inicio: 0, fin: 5 },
      paradas: [],
    });
    await poner("videosClip", { id: "k1", datos: new Blob(["video"], { type: "video/mp4" }) });
    if (version >= 8) {
      await poner("plantillas", {
        id: "t1",
        nombre: "Mi 1-3-2",
        tipo: "sistema",
        creada: ahora,
        actualizado: ahora,
        datos: {
          schemaVersion: 2,
          id: "t1",
          nombre: "Mi 1-3-2",
          tipo: "tactica",
          descripcion: "",
          campo: { tipo: "f7", largo: 60, ancho: 40 },
          vista: "completo",
          orientacion: "auto",
          elementos: [],
          flechas: [],
          textos: [],
          zonas: [],
          dibujos: [],
          pasos: [{ id: "p", duracion: 1.5, posiciones: {} }],
        },
      });
    }
    bd.close();
  }, version);
}

/** La app nueva abre la base de datos y la pasa a la versión actual sin perder nada. */
async function comprobarQueSigueTodo(page: Page, version: 7 | 8) {
  await page.goto("/");
  await expect(page.getByTestId("biblioteca")).toContainText("Ejercicio de antes");
  await page.goto("/#/partidos");
  await expect(page.getByTestId("tarjeta-partido")).toContainText("vs Atarfe");
  await expect(page.getByTestId("tarjeta-partido")).toContainText("1–0");
  await page.goto("/#/clips");
  await expect(page.getByTestId("tarjeta-clip")).toContainText("Golazo");
  const estado = await page.evaluate(
    () =>
      new Promise<{ version: number; tablas: string[]; videos: number }>((res) => {
        const r = indexedDB.open("pizarra-tactica");
        r.onsuccess = () => {
          const bd = r.result;
          const c = bd.transaction("videosClip").objectStore("videosClip").count();
          c.onsuccess = () =>
            res({ version: bd.version, tablas: [...bd.objectStoreNames], videos: c.result });
        };
      }),
  );
  expect(estado.version).toBe(90);
  expect(estado.tablas).toContain("plantillas");
  expect(estado.tablas).toContain("sesiones");
  expect(estado.videos).toBe(1);
  if (version >= 8) {
    await page.goto("/");
    await page.getByRole("tab", { name: /Plantillas/ }).click();
    await expect(page.getByTestId("tarjeta-plantilla")).toContainText("Mi 1-3-2");
  }
  // Y en la sección nueva se puede crear una sesión con el ejercicio de antes.
  await page.goto("/#/sesiones");
  await page.getByRole("button", { name: "+ Nueva sesión" }).click();
  await page.getByRole("button", { name: "Crear sesión" }).click();
  await page.getByRole("button", { name: "+ Añadir ejercicios" }).click();
  await page.getByTestId("lista-elegir-ejercicios").getByText("Ejercicio de antes").click();
  await page.getByRole("button", { name: "Añadir 1" }).click();
  await expect(page.getByTestId("ejercicio-sesion")).toContainText("Ejercicio de antes");
  await expect(page.getByTestId("material-necesario")).toContainText("1 peto rojo");
}
