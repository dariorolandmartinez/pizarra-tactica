import { defineConfig, devices } from "@playwright/test";

const PUERTO = 4173;

export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  fullyParallel: false,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    trace: "off",
  },
  projects: [
    {
      name: "prototipo-tablet",
      testMatch: /prototipo\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, hasTouch: true },
    },
    {
      name: "editor-movil",
      testMatch: /editor\.spec\.ts/,
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "visor-portatil",
      testMatch: /visor\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "plantillas",
      testMatch: /plantillas\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "sesiones",
      testMatch: /sesiones\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "flechas-portatil",
      testMatch: /flechas\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "flechas-movil",
      testMatch: /flechas\.spec\.ts/,
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "animacion-portatil",
      testMatch: /animacion\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "animacion-movil",
      testMatch: /animacion\.spec\.ts/,
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "presentacion-portatil",
      testMatch: /presentacion\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "presentacion-movil",
      testMatch: /presentacion\.spec\.ts/,
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "capas-portatil",
      testMatch: /capas\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "capas-movil",
      testMatch: /capas\.spec\.ts/,
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "sin-conexion",
      testMatch: /sinconexion\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "editor-portatil",
      testMatch: /editor\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `npm run build && node scripts/servir-estatico.mjs`,
    env: { PUERTO: String(PUERTO) },
    url: `http://localhost:${PUERTO}/prototipo/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
