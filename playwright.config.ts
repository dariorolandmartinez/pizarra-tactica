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
      name: "tablet-chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, hasTouch: true },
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
