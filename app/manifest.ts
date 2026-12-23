import type { MetadataRoute } from "next";

// Necesario con la exportación estática: el manifiesto se genera al compilar.
export const dynamic = "force-static";

/**
 * Manifiesto de la app instalable. Las rutas son relativas al propio manifiesto, así valen igual
 * en local (/) que en GitHub Pages (/pizarra-tactica/).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Suite táctica",
    short_name: "Suite táctica",
    description: "Pizarra táctica animada, partidos, clips y estadísticas de fútbol. Sin conexión.",
    id: "./",
    start_url: "./",
    scope: "./",
    display: "standalone",
    orientation: "any",
    background_color: "#0e1116",
    theme_color: "#0e1116",
    lang: "es",
    icons: [
      { src: "iconos/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "iconos/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "iconos/icono-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
