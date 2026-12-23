import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AvisosPwa } from "@/ui/pwa/AvisosPwa";

export const metadata: Metadata = {
  title: "Suite táctica",
  description:
    "Suite táctica de fútbol: pizarra animada, partidos, clips y jugadores. Sin servidor.",
  // iPhone/iPad: nombre y aspecto al añadirla a la pantalla de inicio.
  appleWebApp: { capable: true, title: "Suite táctica", statusBarStyle: "black-translucent" },
};

// Sin zoom de página: el campo gestionará su propio zoom con dos dedos.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0e1116",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className="h-full">
      <body className="h-full">
        {children}
        <AvisosPwa />
      </body>
    </html>
  );
}
