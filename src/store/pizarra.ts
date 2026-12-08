import { applyPatches, enablePatches, produceWithPatches, type Patch } from "immer";
import { create } from "zustand";
import { buscarObjeto, type PizarraEditable, type Receta } from "@/core/model/operaciones";
import { crearPizarraVacia, type Pizarra, type TipoFlecha } from "@/core/model/pizarra";

enablePatches();

export type Herramienta =
  | { readonly tipo: "mover" }
  | { readonly tipo: "colocar"; readonly presetId: string }
  | { readonly tipo: "flecha"; readonly flecha: TipoFlecha }
  | { readonly tipo: "texto" };

export type EstadoGuardado = "sin-cambios" | "pendiente" | "guardado" | "error";

interface Paso {
  readonly hacer: Patch[];
  readonly deshacer: Patch[];
}

/** Deshacer «ilimitado» con un tope de seguridad para la memoria. */
const MAX_PASOS = 500;

interface EstadoPizarra {
  doc: Pizarra;
  cargada: boolean;
  seleccion: string | null;
  herramienta: Herramienta;
  pasado: Paso[];
  futuro: Paso[];
  guardado: EstadoGuardado;

  cargar: (doc: Pizarra) => void;
  aplicar: (receta: Receta, seleccionar?: string | null) => void;
  deshacer: () => void;
  rehacer: () => void;
  seleccionar: (id: string | null) => void;
  fijarHerramienta: (h: Herramienta) => void;
  fijarGuardado: (g: EstadoGuardado) => void;
}

function seleccionValida(doc: Pizarra, id: string | null): string | null {
  return id && buscarObjeto(doc, id) ? id : null;
}

export const usePizarra = create<EstadoPizarra>()((set, get) => ({
  doc: crearPizarraVacia(),
  cargada: false,
  seleccion: null,
  herramienta: { tipo: "mover" },
  pasado: [],
  futuro: [],
  guardado: "sin-cambios",

  cargar: (doc) =>
    set({ doc, cargada: true, seleccion: null, pasado: [], futuro: [], guardado: "sin-cambios" }),

  aplicar: (receta, seleccionar) => {
    const { doc, pasado, seleccion } = get();
    const [nuevo, hacer, deshacer] = produceWithPatches(doc, (borrador) => {
      receta(borrador as unknown as PizarraEditable);
    });
    if (hacer.length === 0) return;
    const sel = seleccionar === undefined ? seleccion : seleccionar;
    set({
      doc: nuevo,
      pasado: [...pasado, { hacer, deshacer }].slice(-MAX_PASOS),
      futuro: [],
      seleccion: seleccionValida(nuevo, sel),
      guardado: "pendiente",
    });
  },

  deshacer: () => {
    const { doc, pasado, futuro, seleccion } = get();
    const paso = pasado.at(-1);
    if (!paso) return;
    const nuevo = applyPatches(doc, paso.deshacer);
    set({
      doc: nuevo,
      pasado: pasado.slice(0, -1),
      futuro: [...futuro, paso],
      seleccion: seleccionValida(nuevo, seleccion),
      guardado: "pendiente",
    });
  },

  rehacer: () => {
    const { doc, pasado, futuro, seleccion } = get();
    const paso = futuro.at(-1);
    if (!paso) return;
    const nuevo = applyPatches(doc, paso.hacer);
    set({
      doc: nuevo,
      pasado: [...pasado, paso],
      futuro: futuro.slice(0, -1),
      seleccion: seleccionValida(nuevo, seleccion),
      guardado: "pendiente",
    });
  },

  seleccionar: (id) => set((s) => ({ seleccion: seleccionValida(s.doc, id) })),
  fijarHerramienta: (herramienta) => set({ herramienta }),
  fijarGuardado: (guardado) => set({ guardado }),
}));
