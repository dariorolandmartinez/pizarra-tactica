import type { Metadata } from "next";
import { CargadorPrototipo } from "@/ui/prototipo/CargadorPrototipo";

export const metadata: Metadata = {
  title: "Prototipo · Pizarra táctica",
};

export default function PaginaPrototipo() {
  return <CargadorPrototipo />;
}
