import Link from "next/link";

export default function Inicio() {
  return (
    <main className="flex h-full flex-col items-center justify-center gap-6 bg-[#1f6b2c] p-6 text-center">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl font-bold tracking-tight text-balance">Pizarra táctica</h1>
        <p className="text-lg text-white/80">Fase 0 · prototipo de riesgos</p>
      </div>
      <p className="max-w-md text-white/75">
        Comprueba el arrastre táctil de 23 fichas y la exportación a MP4 en este dispositivo.
      </p>
      <Link
        href="/prototipo/"
        className="inline-flex min-h-12 items-center rounded-2xl bg-amber-400 px-6 text-lg font-semibold text-slate-950 active:bg-amber-300"
      >
        Abrir prototipo
      </Link>
    </main>
  );
}
