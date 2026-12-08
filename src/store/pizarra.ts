import { applyPatches, enablePatches, produceWithPatches, type Patch } from "immer";
import { create } from "zustand";
import { buscarObjeto, type PizarraEditable, type Receta } from "@/core/model/operaciones";
import {
  crearPizarraVacia,
  type FormaZona,
  type Pizarra,
  type TipoFlecha,
} from "@/core/model/pizarra";

enablePatches();

export type Herramienta =
  | { readonly tipo: "mover" }
  | { readonly tipo: "colocar"; readonly presetId: string }
  | { readonly tipo: "flecha"; readonly flecha: TipoFlecha }
  | { readonly tipo: "texto" }
  | { readonly tipo: "zona"; readonly forma: FormaZona }
  | { readonly tipo: "lapiz" };

/** Zoom y desplazamiento del usuario sobre la vista ajustada (no forma parte del documento). */
export interface Zoom {
  readonly escala: number;
  readonly x: number;
  readonly y: number;
}

export const ZOOM_INICIAL: Zoom = { escala: 1, x: 0, y: 0 };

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
  /** El ejercicio pedido no existe en este dispositivo. */
  noEncontrada: boolean;
  /** Paso de la animación que se está viendo y editando. */
  pasoActual: number;
  reproduciendo: boolean;
  seleccion: string | null;
  herramienta: Herramienta;
  pasado: Paso[];
  futuro: Paso[];
  guardado: EstadoGuardado;
  zoom: Zoom;

  cargar: (doc: Pizarra) => void;
  descargar: () => void;
  marcarNoEncontrada: () => void;
  fijarPaso: (indice: number) => void;
  fijarReproduciendo: (v: boolean) => void;
  aplicar: (receta: Receta, seleccionar?: string | null) => void;
  deshacer: () => void;
  rehacer: () => void;
  seleccionar: (id: string | null) => void;
  fijarHerramienta: (h: Herramienta) => void;
  fijarGuardado: (g: EstadoGuardado) => void;
  fijarZoom: (z: Zoom) => void;
}

function seleccionValida(doc: Pizarra, id: string | null): string | null {
  return id && buscarObjeto(doc, id) ? id : null;
}

export const usePizarra = create<EstadoPizarra>()((set, get) => ({
  doc: crearPizarraVacia(),
  cargada: false,
  noEncontrada: false,
  pasoActual: 0,
  reproduciendo: false,
  seleccion: null,
  herramienta: { tipo: "mover" },
  pasado: [],
  futuro: [],
  guardado: "sin-cambios",
  zoom: ZOOM_INICIAL,

  cargar: (doc) =>
    set({
      doc,
      cargada: true,
      noEncontrada: false,
      pasoActual: 0,
      reproduciendo: false,
      herramienta: { tipo: "mover" },
      seleccion: null,
      pasado: [],
      futuro: [],
      guardado: "sin-cambios",
      zoom: ZOOM_INICIAL,
    }),

  descargar: () =>
    set({ cargada: false, noEncontrada: false, seleccion: null, reproduciendo: false }),
  marcarNoEncontrada: () => set({ cargada: false, noEncontrada: true }),
  fijarPaso: (indice) =>
    set((s) => ({
      pasoActual: Math.min(Math.max(0, indice), s.doc.pasos.length - 1),
      seleccion: null,
    })),
  fijarReproduciendo: (reproduciendo) => set({ reproduciendo, seleccion: null }),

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
      pasoActual: Math.min(get().pasoActual, nuevo.pasos.length - 1),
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
      pasoActual: Math.min(get().pasoActual, nuevo.pasos.length - 1),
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
      pasoActual: Math.min(get().pasoActual, nuevo.pasos.length - 1),
      guardado: "pendiente",
    });
  },

  seleccionar: (id) => set((s) => ({ seleccion: seleccionValida(s.doc, id) })),
  fijarHerramienta: (herramienta) => set({ herramienta }),
  fijarGuardado: (guardado) => set({ guardado }),
  fijarZoom: (zoom) => set({ zoom }),
}));
