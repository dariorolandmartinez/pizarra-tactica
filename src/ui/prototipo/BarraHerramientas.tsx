import { Boton } from "../Boton";

export type OrigenPosicion = "ejemplo" | "guardada";

interface Props {
  origenA: OrigenPosicion;
  origenB: OrigenPosicion;
  reproduciendo: boolean;
  exportando: boolean;
  panelAbierto: boolean;
  alGuardarA: () => void;
  alGuardarB: () => void;
  alIrA: () => void;
  alIrB: () => void;
  alReproducir: () => void;
  alExportar: () => void;
  alAlternarPanel: () => void;
}

function Grupo({ children, etiqueta }: { children: React.ReactNode; etiqueta: string }) {
  return (
    <div
      role="group"
      aria-label={etiqueta}
      className="flex items-center gap-1 rounded-2xl bg-white/6 p-1"
    >
      {children}
    </div>
  );
}

function Estado({ origen }: { origen: OrigenPosicion }) {
  return (
    <span
      className={`ml-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
        origen === "guardada" ? "bg-emerald-400/25 text-emerald-200" : "bg-white/10 text-white/60"
      }`}
    >
      {origen === "guardada" ? "guardada" : "ejemplo"}
    </span>
  );
}

export function BarraHerramientas(p: Props) {
  const bloqueo = p.reproduciendo || p.exportando;
  return (
    <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-3xl bg-slate-950/85 p-1.5 shadow-2xl ring-1 ring-white/10 backdrop-blur">
      <Grupo etiqueta="Posición A">
        <Boton
          onClick={p.alGuardarA}
          disabled={bloqueo}
          title="Guarda la colocación actual como posición A"
        >
          Guardar posición A
          <Estado origen={p.origenA} />
        </Boton>
        <Boton
          variante="fantasma"
          onClick={p.alIrA}
          disabled={bloqueo}
          title="Coloca las fichas en A"
        >
          Ir a A
        </Boton>
      </Grupo>
      <Grupo etiqueta="Posición B">
        <Boton
          onClick={p.alGuardarB}
          disabled={bloqueo}
          title="Guarda la colocación actual como posición B"
        >
          Guardar posición B
          <Estado origen={p.origenB} />
        </Boton>
        <Boton
          variante="fantasma"
          onClick={p.alIrB}
          disabled={bloqueo}
          title="Coloca las fichas en B"
        >
          Ir a B
        </Boton>
      </Grupo>
      <Boton
        onClick={p.alReproducir}
        disabled={p.exportando}
        className="min-w-32"
        aria-pressed={p.reproduciendo}
      >
        {p.reproduciendo ? "■ Detener" : "▶ Reproducir"}
      </Boton>
      <Boton variante="principal" onClick={p.alExportar} disabled={p.exportando}>
        Exportar MP4
      </Boton>
      <Boton variante="fantasma" onClick={p.alAlternarPanel} aria-pressed={p.panelAbierto}>
        {p.panelAbierto ? "Ocultar diagnóstico" : "Diagnóstico"}
      </Boton>
    </div>
  );
}
