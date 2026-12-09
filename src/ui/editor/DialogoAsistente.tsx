"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { previsualizar, recetaAsistente } from "@/core/asistente/aplicar";
import { interpretar } from "@/core/asistente/interpretar";
import {
  BLOQUES,
  MAX_JUGADORES,
  ORDEN_SITUACIONES,
  SITUACIONES,
  equipoConBalon,
  lineasDe,
  planPorDefecto,
  resumirPlan,
  sistemasPara,
  textoSistema,
  usaDefensa,
  usaPorteros,
  usaSistema,
  FORMAS,
  MAX_GRUPO,
  OBJETOS_LIBRES,
  ORDEN_OBJETOS,
  colorDeGrupo,
  grupoPorDefecto,
  siguienteForma,
  textoGrupo,
  type GrupoLibre,
  type Equipo,
  type EquipoPlan,
  type PlanAsistente,
} from "@/core/asistente/plan";
import { camaraEditor, orientacionEfectiva, rectVisible } from "@/core/geometry/camaraEditor";
import { PALETA, tonoVisible } from "@/core/model/elementos";
import { estaVacia } from "@/core/model/operaciones";
import { escuchar, vozDisponible } from "@/input/voz";
import { pintarPizarra } from "@/render/pintarPizarra";
import { COLORES } from "@/render/pintores";
import { usePizarra, ZOOM_INICIAL } from "@/store/pizarra";
import { Boton } from "../Boton";
import { IconoMicrofono } from "../iconos";
import { Modal } from "../Modal";

const EJEMPLOS = [
  "7 en 2-3-1 en medio campo y 5 presionando a pares",
  "Rondo 5 contra 2",
  "Ataque 4 contra 3 y portero",
  "Partido 3-2-1 contra 2-3-1",
  "5 rojos en círculo, 4 conos alrededor, 3 balones en medio y un comodín verde en el medio",
];

const ERRORES_VOZ: Record<string, string> = {
  "not-allowed": "Permite el micrófono en el navegador o usa el micrófono del teclado.",
  "service-not-allowed": "Permite el micrófono en el navegador o usa el micrófono del teclado.",
  network: "El dictado del navegador necesita internet. Usa el micrófono del teclado.",
  "no-speech": "No te he oído. Prueba otra vez.",
  "no-disponible": "Este navegador no tiene dictado. Usa el micrófono del teclado.",
};

function Chip({
  activo,
  children,
  onClick,
  etiqueta,
}: {
  activo: boolean;
  children: ReactNode;
  onClick: () => void;
  etiqueta?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      aria-label={etiqueta}
      className={`min-h-11 rounded-xl px-3 text-[14px] font-semibold transition-colors ${
        activo
          ? "bg-amber-400 text-white"
          : "bg-white/8 text-white hover:bg-white/14 active:bg-white/20"
      }`}
    >
      {children}
    </button>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[13px] font-semibold text-white/60">{titulo}</h3>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </section>
  );
}

function Contador({
  etiqueta,
  valor,
  min,
  alCambiar,
}: {
  etiqueta: string;
  valor: number;
  min: number;
  alCambiar: (n: number) => void;
}) {
  const boton =
    "grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-xl font-semibold active:bg-white/20 disabled:opacity-35";
  return (
    <div className="flex items-center gap-1" role="group" aria-label={etiqueta}>
      <button
        type="button"
        className={boton}
        aria-label={`Menos: ${etiqueta}`}
        disabled={valor <= min}
        onClick={() => alCambiar(valor - 1)}
      >
        −
      </button>
      <span
        className="w-28 text-center text-[15px] font-semibold whitespace-nowrap"
        data-testid={`cuenta-${etiqueta}`}
      >
        {valor} {valor === 1 ? "jugador" : "jugadores"}
      </span>
      <button
        type="button"
        className={boton}
        aria-label={`Más: ${etiqueta}`}
        disabled={valor >= MAX_JUGADORES}
        onClick={() => alCambiar(valor + 1)}
      >
        +
      </button>
    </div>
  );
}

function VistaPrevia({ plan, reemplazar }: { plan: PlanAsistente; reemplazar: boolean }) {
  const doc = usePizarra((s) => s.doc);
  const ref = useRef<HTMLCanvasElement>(null);
  const previa = useMemo(() => previsualizar(doc, plan, reemplazar), [doc, plan, reemplazar]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    canvas.width = w;
    canvas.height = h;
    const rect = rectVisible(previa.campo, previa.vista);
    const orientacion = orientacionEfectiva("auto", w, h, rect);
    ctx.fillStyle = COLORES.exterior;
    ctx.fillRect(0, 0, w, h);
    pintarPizarra(ctx, previa, camaraEditor(rect, orientacion, w, h));
  }, [previa]);

  return (
    <canvas
      ref={ref}
      data-testid="previa-asistente"
      aria-label="Vista previa"
      className="h-44 w-full shrink-0 rounded-2xl sm:h-52"
    />
  );
}

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Modo libre: lo que se va a colocar, una línea por grupo, y botones para añadir más. */
function SeccionLibre({
  grupos,
  alCambiar,
}: {
  grupos: readonly GrupoLibre[];
  alCambiar: (g: GrupoLibre[]) => void;
}) {
  const cambiarGrupo = (i: number, g: GrupoLibre) =>
    alCambiar(grupos.map((x, j) => (j === i ? g : x)));
  const boton =
    "grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-lg font-semibold active:bg-white/20 disabled:opacity-35";
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-[13px] font-semibold text-white/60">Lo que se va a colocar</h3>
      {grupos.length === 0 && (
        <p className="text-[13px] text-white/55">
          Escribe arriba lo que quieres (por ejemplo «5 rojos en círculo, 4 conos alrededor y 3
          balones en medio») o añádelo con los botones de abajo.
        </p>
      )}
      <ul className="flex flex-col gap-1.5" data-testid="grupos-libres">
        {grupos.map((g, i) => {
          const color = colorDeGrupo(g);
          return (
            <li
              key={i}
              className="flex flex-col gap-1.5 rounded-2xl bg-white/5 p-1.5 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <button
                  type="button"
                  aria-label={`Cambiar color: ${textoGrupo(g)}`}
                  className="h-9 w-9 shrink-0 rounded-full ring-1 ring-white/40"
                  style={{ background: tonoVisible(color) }}
                  onClick={() => {
                    const k = PALETA.findIndex((c) => c === color.toLowerCase());
                    cambiarGrupo(i, { ...g, color: PALETA[(k + 1) % PALETA.length]! });
                  }}
                />
                <span className="min-w-0 flex-1 px-1 text-[14px] font-semibold">
                  {textoGrupo(g)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 self-end sm:self-auto">
                <button
                  type="button"
                  className="min-h-10 rounded-xl bg-white/10 px-2.5 text-[13px] font-semibold active:bg-white/20"
                  aria-label={`Cambiar forma (ahora ${FORMAS[g.forma]})`}
                  onClick={() => cambiarGrupo(i, { ...g, forma: siguienteForma(g.forma) })}
                >
                  {mayuscula(FORMAS[g.forma])} ↻
                </button>
                <button
                  type="button"
                  className={boton}
                  aria-label={`Uno menos: ${OBJETOS_LIBRES[g.objeto].varios}`}
                  disabled={g.cantidad <= 1}
                  onClick={() => cambiarGrupo(i, { ...g, cantidad: g.cantidad - 1 })}
                >
                  −
                </button>
                <button
                  type="button"
                  className={boton}
                  aria-label={`Uno más: ${OBJETOS_LIBRES[g.objeto].varios}`}
                  disabled={g.cantidad >= MAX_GRUPO}
                  onClick={() => cambiarGrupo(i, { ...g, cantidad: g.cantidad + 1 })}
                >
                  +
                </button>
                <button
                  type="button"
                  className={boton}
                  aria-label={`Quitar: ${textoGrupo(g)}`}
                  onClick={() => alCambiar(grupos.filter((_, j) => j !== i))}
                >
                  ×
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Añadir">
        {ORDEN_OBJETOS.map((obj) => (
          <button
            key={obj}
            type="button"
            className="min-h-10 rounded-xl bg-white/8 px-3 text-[13px] font-semibold text-white hover:bg-white/14 active:bg-white/20"
            onClick={() => alCambiar([...grupos, grupoPorDefecto(obj, grupos)])}
          >
            + {mayuscula(OBJETOS_LIBRES[obj].varios)}
          </button>
        ))}
      </div>
    </section>
  );
}

export function DialogoAsistente({
  alCerrar,
  alCreado,
}: {
  alCerrar: () => void;
  alCreado: (avisos: string[]) => void;
}) {
  const doc = usePizarra((s) => s.doc);
  const vacia = estaVacia(doc) && doc.pasos.length === 1;
  const [plan, setPlan] = useState<PlanAsistente>(() => planPorDefecto("libre", doc.campo));
  const [texto, setTexto] = useState("");
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [escuchando, setEscuchando] = useState(false);
  const pararVoz = useRef<(() => void) | null>(null);
  const [reemplazar, setReemplazar] = useState(false);
  const hayVoz = vozDisponible();

  useEffect(() => () => pararVoz.current?.(), []);

  const cambiar = (p: PlanAsistente) => setPlan(p);
  const cambiarEquipo = (eq: Equipo, cambios: Partial<EquipoPlan>) =>
    cambiar({ ...plan, [eq]: { ...plan[eq], ...cambios } });

  const entender = (frase: string) => {
    if (!frase.trim()) return;
    const r = interpretar(frase, plan, doc.campo);
    if (r.entendido) {
      cambiar(r.plan);
      setMensaje({ ok: true, texto: `He entendido: ${resumirPlan(r.plan)}` });
    } else {
      setMensaje({
        ok: false,
        texto:
          "No he entendido la frase. Prueba como en los ejemplos o elige abajo con los botones.",
      });
    }
  };

  const dictar = () => {
    if (escuchando) {
      pararVoz.current?.();
      return;
    }
    setMensaje(null);
    setEscuchando(true);
    let ultimo = "";
    pararVoz.current = escuchar(
      (t) => {
        ultimo = t;
        setTexto(t);
      },
      (error) => {
        setEscuchando(false);
        pararVoz.current = null;
        if (ultimo) entender(ultimo);
        else if (error)
          setMensaje({ ok: false, texto: ERRORES_VOZ[error] ?? ERRORES_VOZ["no-speech"]! });
      },
    );
  };

  const crear = () => {
    const s = usePizarra.getState();
    const { receta, avisos } = recetaAsistente(s.doc, plan, reemplazar && !vacia);
    s.aplicar(receta, null);
    s.fijarZoom(ZOOM_INICIAL);
    alCreado(avisos);
  };

  const porteros = usaPorteros(plan.situacion);
  const defiendeRival = equipoConBalon(plan.situacion) === "propio";

  const equipoUI = (eq: Equipo, titulo: string) => {
    const e = plan[eq];
    return (
      <Seccion titulo={titulo}>
        <Contador
          etiqueta={eq === "propio" ? "mi equipo" : "rival"}
          valor={e.jugadores}
          min={eq === "propio" ? 1 : 0}
          alCambiar={(n) => cambiarEquipo(eq, { jugadores: n, sistema: null })}
        />
        {porteros && (
          <Chip activo={e.portero} onClick={() => cambiarEquipo(eq, { portero: !e.portero })}>
            {e.portero ? "Con portero" : "Sin portero"}
          </Chip>
        )}
        {usaSistema(plan, eq) && e.jugadores > 1 && (
          <div className="flex w-full flex-wrap gap-2">
            {sistemasPara(e.jugadores).map((s) => {
              const t = textoSistema(s);
              return (
                <Chip
                  key={t}
                  activo={textoSistema(lineasDe(e)) === t}
                  onClick={() => cambiarEquipo(eq, { sistema: s })}
                >
                  {t}
                </Chip>
              );
            })}
          </div>
        )}
        <div className="flex w-full flex-wrap gap-1.5" role="group" aria-label={`Color: ${titulo}`}>
          {PALETA.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              aria-pressed={e.color === c}
              onClick={() => cambiarEquipo(eq, { color: c })}
              className={`h-9 w-9 rounded-full ring-white/30 ${e.color === c ? "ring-4 ring-amber-400" : "ring-1"}`}
              style={{ background: tonoVisible(c) }}
            />
          ))}
        </div>
      </Seccion>
    );
  };

  return (
    <Modal titulo="Asistente" alCerrar={alCerrar}>
      <form
        className="flex flex-col gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          entender(texto);
        }}
      >
        <label htmlFor="frase-asistente" className="text-[14px] text-white/75">
          Escribe o dicta lo que quieres montar
        </label>
        <div className="flex gap-2">
          <input
            id="frase-asistente"
            value={texto}
            onChange={(ev) => setTexto(ev.target.value)}
            placeholder="Ej.: 7 en 2-3-1 y 5 presionando a pares"
            enterKeyHint="go"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 rounded-xl bg-white/10 px-3 text-[16px] text-white placeholder:text-white/40 focus:outline-2 focus:outline-amber-400"
          />
          {hayVoz && (
            <button
              type="button"
              onClick={dictar}
              aria-label={escuchando ? "Parar dictado" : "Dictar con el micrófono"}
              aria-pressed={escuchando}
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
                escuchando
                  ? "animate-pulse bg-red-500 text-white"
                  : "bg-white/10 text-white active:bg-white/20"
              }`}
            >
              <IconoMicrofono />
            </button>
          )}
          <Boton type="submit" variante="principal" disabled={!texto.trim()}>
            Entender
          </Boton>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {EJEMPLOS.map((e) => (
            <button
              key={e}
              type="button"
              className="rounded-full bg-white/6 px-3 py-1.5 text-[12px] text-white/75 hover:bg-white/12 active:bg-white/20"
              onClick={() => {
                setTexto(e);
                entender(e);
              }}
            >
              {e}
            </button>
          ))}
        </div>
        {escuchando && (
          <p className="text-[13px] text-amber-300">
            Escuchando… habla tranquilo. Pulsa otra vez el micrófono cuando termines.
          </p>
        )}
        {mensaje && (
          <p
            role="status"
            data-testid="mensaje-asistente"
            className={`text-[13px] ${mensaje.ok ? "text-emerald-300" : "text-red-200"}`}
          >
            {mensaje.texto}
          </p>
        )}
        {!hayVoz && (
          <p className="text-[12px] text-white/45">
            Para hablar, usa el micrófono del teclado del móvil.
          </p>
        )}
      </form>

      <VistaPrevia plan={plan} reemplazar={reemplazar && !vacia} />

      <section className="flex flex-col gap-2">
        <label htmlFor="situacion-asistente" className="text-[13px] font-semibold text-white/60">
          ¿Qué quieres montar?
        </label>
        <select
          id="situacion-asistente"
          value={plan.situacion}
          onChange={(ev) => {
            const s = ev.target.value as PlanAsistente["situacion"];
            cambiar(
              planPorDefecto(s, doc.campo, { propio: plan.propio.color, rival: plan.rival.color }),
            );
          }}
          className="min-h-11 rounded-xl bg-white/10 px-3 text-[15px] font-semibold text-white focus:outline-2 focus:outline-amber-400"
        >
          {ORDEN_SITUACIONES.map((s) => (
            <option key={s} value={s} className="bg-slate-900">
              {s === "libre" ? "Libre (lo que quieras)" : SITUACIONES[s].nombre}
            </option>
          ))}
        </select>
        <p className="text-[12px] text-white/50">{SITUACIONES[plan.situacion].descripcion}</p>
      </section>

      {plan.situacion === "libre" ? (
        <SeccionLibre grupos={plan.grupos} alCambiar={(grupos) => cambiar({ ...plan, grupos })} />
      ) : (
        <>
          {equipoUI("propio", "Mi equipo")}
          {equipoUI("rival", "Rival")}
        </>
      )}

      {usaDefensa(plan.situacion) && (
        <Seccion titulo={defiendeRival ? "Cómo defiende el rival" : "Cómo presiona mi equipo"}>
          <Chip
            activo={plan.defensa === "pares"}
            onClick={() => cambiar({ ...plan, defensa: "pares" })}
          >
            A pares
          </Chip>
          <Chip
            activo={plan.defensa === "sistema"}
            onClick={() => cambiar({ ...plan, defensa: "sistema" })}
          >
            En su sistema
          </Chip>
          {plan.defensa === "sistema" &&
            (["alto", "medio", "bajo"] as const).map((b) => (
              <Chip
                key={b}
                activo={plan.bloque === b}
                onClick={() => cambiar({ ...plan, bloque: b })}
              >
                {BLOQUES[b]}
              </Chip>
            ))}
        </Seccion>
      )}

      <Seccion titulo="Campo">
        {plan.situacion !== "partido" && (
          <>
            <Chip
              activo={plan.vista === "medio"}
              onClick={() => cambiar({ ...plan, vista: "medio" })}
            >
              Medio campo
            </Chip>
            <Chip
              activo={plan.vista === "completo"}
              onClick={() => cambiar({ ...plan, vista: "completo" })}
            >
              Campo completo
            </Chip>
          </>
        )}
        {plan.situacion !== "libre" && (
          <Chip activo={plan.balon} onClick={() => cambiar({ ...plan, balon: !plan.balon })}>
            {plan.balon ? "Con balón" : "Sin balón"}
          </Chip>
        )}
      </Seccion>

      {!vacia && (
        <Seccion titulo="La pizarra ya tiene cosas">
          <Chip activo={!reemplazar} onClick={() => setReemplazar(false)}>
            Añadir a lo que hay
          </Chip>
          <Chip activo={reemplazar} onClick={() => setReemplazar(true)}>
            Empezar de cero
          </Chip>
        </Seccion>
      )}

      <div className="sticky -bottom-5 -mx-5 -mb-5 flex justify-end gap-2 bg-slate-900/95 px-5 py-3 backdrop-blur">
        <Boton variante="fantasma" onClick={alCerrar}>
          Cancelar
        </Boton>
        <Boton
          variante="principal"
          onClick={crear}
          data-testid="crear-asistente"
          disabled={plan.situacion === "libre" && plan.grupos.length === 0}
        >
          Colocar en la pizarra
        </Boton>
      </div>
    </Modal>
  );
}
