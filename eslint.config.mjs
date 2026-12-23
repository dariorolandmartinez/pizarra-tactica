import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    // El núcleo es TypeScript puro: prohibido importar React, Konva o Next.
    files: ["src/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["react", "react-*", "konva", "konva/*", "next", "next/*"],
              message: "src/core no puede depender de React, Konva ni Next.",
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "test-results/**",
    "playwright-report/**",
    "public/mediapipe/**",
    // Plantilla del programa de la app sin conexión: tiene huecos que se rellenan al compilar.
    "scripts/sw-plantilla.js",
  ]),
]);

export default eslintConfig;
