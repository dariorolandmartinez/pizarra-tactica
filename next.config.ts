import type { NextConfig } from "next";

/**
 * Exportación estática pura: sin servidor, sin rutas de API.
 * En GitHub Pages la app vive bajo /<nombre-del-repo>; el workflow de despliegue
 * pasa ese prefijo en NEXT_PUBLIC_BASE_PATH. En local queda vacío.
 */
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  assetPrefix: basePath || undefined,
  images: { unoptimized: true },
  reactStrictMode: true,
  // cacheComponents y partialPrefetching no son compatibles con output: 'export'.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
