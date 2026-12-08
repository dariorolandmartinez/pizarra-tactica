import { rectVisible } from "../geometry/camaraEditor";
import type { Vec2 } from "../geometry/vec";
import { ELEMENTOS, PALETA } from "../model/elementos";
import { factorTamano, type Campo, type TipoElemento, type Vista } from "../model/pizarra";
import { colocarLibre } from "./libre";
import { equipoConBalon, lineasDe, type EquipoPlan, type PlanAsistente, type Equipo } from "./plan";

/** Una ficha que el asistente quiere colocar (en metros, como todo el modelo). */
export interface FichaPlan {
  tipo: TipoElemento;
  x: number;
  y: number;
  /** Grados; las porterías del modo libre miran al centro. */
  rotacion?: number;
  color: string;
  equipo?: Equipo;
  portero?: boolean;
}

export interface Colocacion {
  fichas: FichaPlan[];
  /** Espacios marcados (rondo, posesión), por esquinas. */
  zonas: { a: Vec2; b: Vec2 }[];
  vista: Vista;
  avisos: string[];
}

const COLORES_PORTERO = ["#16a34a", "#111827", "#a855f7", "#f97316", "#facc15"] as const;

/** Profundidad (fracción del largo, desde la propia portería) de la primera y la última línea. */
const PROFUNDIDAD = {
  salida: [0.17, 0.45],
  ataque: [0.58, 0.83],
  partido: [0.15, 0.42],
} as const;

/** Profundidad del equipo que defiende en sistema, medida desde su portería. */
const PROFUNDIDAD_BLOQUE = {
  alto: [0.5, 0.8],
  medio: [0.3, 0.6],
  bajo: [0.12, 0.38],
} as const;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Colores de portero que no se confunden con los equipos. */
function coloresPortero(plan: PlanAsistente): { propio: string; rival: string } {
  const usados = new Set([plan.propio.color.toLowerCase(), plan.rival.color.toLowerCase()]);
  const libres = COLORES_PORTERO.filter((c) => !usados.has(c));
  const propio = libres[0] ?? PALETA[5];
  const rival = libres.find((c) => c !== propio) ?? PALETA[8];
  return { propio, rival };
}

export function colocar(plan: PlanAsistente, campo: Campo): Colocacion {
  const L = campo.largo;
  const W = campo.ancho;
  const f = factorTamano(campo);
  const radio = (ELEMENTOS.jugador.ancho / 2) * f;
  const radioBalon = (ELEMENTOS.balon.ancho / 2) * f;
  /** Distancia entre centros de un jugador y quien le marca (casi pegados). */
  const sep = 2 * radio + 0.6 * f;
  const porteros = coloresPortero(plan);

  const dentro = (p: Vec2): Vec2 => ({
    x: clamp(p.x, radio, L - radio),
    y: clamp(p.y, radio, W - radio),
  });
  const xDesde = (porteria: number, d: number) => (porteria === 0 ? d : L - d);

  /** Posiciones a lo ancho de una línea de k jugadores. */
  const linea = (k: number): number[] => {
    if (k <= 1) return [W / 2];
    const fraccion = k === 2 ? 0.42 : k === 3 ? 0.56 : k === 4 ? 0.66 : k === 5 ? 0.74 : 0.8;
    const paso = (W * fraccion) / (k - 1);
    return Array.from({ length: k }, (_, j) => W / 2 + (j - (k - 1) / 2) * paso);
  };

  /** Jugadores de campo por líneas, de atrás adelante. */
  const sistema = (lineas: readonly number[], porteria: number, desde: number, hasta: number) => {
    const n = lineas.length;
    const res: Vec2[] = [];
    lineas.forEach((k, i) => {
      const d = n === 1 ? (desde + hasta) / 2 : desde + ((hasta - desde) * i) / (n - 1);
      for (const y of linea(k)) res.push(dentro({ x: xDesde(porteria, d * L), y }));
    });
    return res;
  };

  const posPortero = (porteria: number): Vec2 => ({
    x: xDesde(porteria, Math.max(radio + 0.5 * f, 0.035 * L)),
    y: W / 2,
  });

  const fichas: FichaPlan[] = [];
  const zonas: Colocacion["zonas"] = [];
  const poner = (e: EquipoPlan, eq: Equipo, pos: readonly Vec2[], portero?: Vec2) => {
    if (portero)
      fichas.push({ tipo: "jugador", ...portero, color: porteros[eq], equipo: eq, portero: true });
    for (const p of pos) fichas.push({ tipo: "jugador", ...p, color: e.color, equipo: eq });
  };
  const ponerBalon = (junto: Vec2, hacia: Vec2) => {
    const d = radio + radioBalon + 0.25 * f;
    // Hacia donde juega, un poco en diagonal para no tapar a nadie.
    const ang = Math.atan2(hacia.y - junto.y, hacia.x - junto.x) + 0.6;
    fichas.push({
      tipo: "balon",
      ...dentro({ x: junto.x + Math.cos(ang) * d, y: junto.y + Math.sin(ang) * d }),
      color: "#ffffff",
    });
  };

  /** Cada defensor junto a su par, del lado de su portería y un poco hacia dentro. */
  const marcar = (atacantes: readonly Vec2[], n: number, haciaX: number): Vec2[] => {
    const res: Vec2[] = [];
    for (const a of atacantes.slice(0, n)) {
      const hacia = clamp((W / 2 - a.y) * 0.12, -1, 1) * f;
      res.push(dentro({ x: a.x + haciaX * sep, y: a.y + hacia }));
    }
    const sobran = n - res.length;
    if (sobran > 0) {
      // Los que no tienen par quedan de apoyo, por delante de los demás hacia su portería.
      const base = res.length
        ? res.reduce((s, p) => s + p.x, 0) / res.length
        : atacantes.reduce((s, p) => s + p.x, 0) / Math.max(1, atacantes.length);
      const ys = linea(sobran);
      for (const y of ys) res.push(dentro({ x: base + haciaX * 8 * f, y }));
    }
    return res;
  };

  let vista: Vista = plan.vista;
  const avisos: string[] = [];
  const s = plan.situacion;

  if (s === "salida" || s === "presion" || s === "ataque") {
    const conBalon = equipoConBalon(s);
    const sinBalon: Equipo = conBalon === "propio" ? "rival" : "propio";
    const A = plan[conBalon];
    const D = plan[sinBalon];
    const porteriaA = s === "ataque" ? 0 : s === "presion" || vista === "medio" ? L : 0;
    const porteriaD = L - porteriaA;
    const haciaX = porteriaA === 0 ? 1 : -1;
    const [desde, hasta] = s === "ataque" ? PROFUNDIDAD.ataque : PROFUNDIDAD.salida;

    const posA = sistema(lineasDe(A), porteriaA, desde, hasta);
    const porteroA = A.portero ? posPortero(porteriaA) : undefined;
    poner(A, conBalon, posA, porteroA);

    if (D.jugadores > 0) {
      let posD: Vec2[];
      if (plan.defensa === "pares") {
        const prof = (p: Vec2) => Math.abs(p.x - porteriaA);
        const centro = (p: Vec2) => Math.abs(p.y - W / 2);
        const orden = [...posA].sort((p, q) =>
          s === "ataque"
            ? prof(q) - prof(p) || centro(p) - centro(q)
            : prof(p) - prof(q) || centro(p) - centro(q),
        );
        // Si sobran defensores, el siguiente aprieta al portero.
        if (porteroA && D.jugadores > orden.length) orden.push(porteroA);
        posD = marcar(orden, D.jugadores, haciaX);
      } else {
        const [d0, d1] = PROFUNDIDAD_BLOQUE[plan.bloque];
        posD = sistema(lineasDe(D), porteriaD, d0, d1);
      }
      poner(D, sinBalon, posD, D.portero ? posPortero(porteriaD) : undefined);
    } else if (D.portero) {
      poner(D, sinBalon, [], posPortero(porteriaD));
    }

    if (plan.balon) {
      const haciaPorteria = { x: xDesde(porteriaA, L), y: W / 2 };
      if (s !== "ataque" && porteroA) ponerBalon(porteroA, haciaPorteria);
      else if (posA.length) {
        const prof = (p: Vec2) => Math.abs(p.x - porteriaA);
        const centro = (p: Vec2) => Math.abs(p.y - W / 2);
        const portador = [...posA].sort((p, q) => prof(p) - prof(q) || centro(p) - centro(q))[0]!;
        ponerBalon(portador, haciaPorteria);
      }
    }
  } else if (s === "partido") {
    vista = "completo";
    const [desde, hasta] = PROFUNDIDAD.partido;
    const { propio, rival } = plan;
    poner(
      propio,
      "propio",
      sistema(lineasDe(propio), 0, desde, hasta),
      propio.portero ? posPortero(0) : undefined,
    );
    poner(
      rival,
      "rival",
      sistema(lineasDe(rival), L, desde, hasta),
      rival.portero ? posPortero(L) : undefined,
    );
    if (plan.balon) fichas.push({ tipo: "balon", x: L / 2, y: W / 2, color: "#ffffff" });
  } else if (s === "libre") {
    fichas.push(...colocarLibre(plan.grupos, campo, vista));
  } else {
    // Rondo y posesión: un espacio en el centro de lo que se ve.
    const rect = rectVisible(campo, vista);
    const x0 = Math.max(0, rect.x0);
    const largoVisible = Math.min(L, rect.x1) - x0;
    const c: Vec2 = { x: x0 + largoVisible / 2, y: W / 2 };
    const a = plan.propio.jugadores;
    const b = plan.rival.jugadores;
    let medioX: number;
    let medioY: number;
    let posA: Vec2[];
    if (s === "rondo") {
      const lado = Math.min(clamp(6 + 1.6 * a, 9, 22), 0.8 * W, 0.8 * largoVisible);
      medioX = lado / 2;
      medioY = lado / 2;
      // Por el perímetro del cuadrado, repartidos a partes iguales desde el centro de un lado.
      posA = Array.from({ length: a }, (_, i) => {
        let t = (lado / 2 + (i * 4 * lado) / Math.max(1, a)) % (4 * lado);
        if (t < lado) return { x: c.x - lado / 2 + t, y: c.y + lado / 2 };
        t -= lado;
        if (t < lado) return { x: c.x + lado / 2, y: c.y + lado / 2 - t };
        t -= lado;
        if (t < lado) return { x: c.x + lado / 2 - t, y: c.y - lado / 2 };
        t -= lado;
        return { x: c.x - lado / 2, y: c.y - lado / 2 + t };
      });
      const r = Math.min(2.4 * f + radio, lado / 4);
      const posB = Array.from({ length: b }, (_, i) => {
        const ang = Math.PI / 4 + (i * 2 * Math.PI) / Math.max(1, b);
        return b === 1 ? c : { x: c.x + Math.cos(ang) * r, y: c.y + Math.sin(ang) * r };
      });
      poner(plan.propio, "propio", posA.map(dentro));
      poner(plan.rival, "rival", posB.map(dentro));
    } else {
      const n = a + b;
      medioX = Math.min(clamp(10 + 2.5 * n, 16, 50), 0.85 * largoVisible) / 2;
      medioY = Math.min(clamp(8 + 2 * n, 12, 40), 0.85 * W) / 2;
      posA = Array.from({ length: a }, (_, i) => {
        const ang = Math.PI + (i * 2 * Math.PI) / Math.max(1, a);
        return { x: c.x + Math.cos(ang) * medioX * 0.62, y: c.y + Math.sin(ang) * medioY * 0.62 };
      });
      const posB = posA.slice(0, b).map((p) => {
        const dx = c.x - p.x;
        const dy = c.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        return { x: p.x + (dx / d) * sep, y: p.y + (dy / d) * sep };
      });
      for (let i = posB.length; i < b; i++) {
        const ang = (i * 2 * Math.PI) / Math.max(1, b - posA.length);
        posB.push({ x: c.x + Math.cos(ang) * 1.5 * radio, y: c.y + Math.sin(ang) * 1.5 * radio });
      }
      poner(plan.propio, "propio", posA.map(dentro));
      poner(plan.rival, "rival", posB.map(dentro));
    }
    const esquinaA = dentro({ x: c.x - medioX, y: c.y - medioY });
    const esquinaB = dentro({ x: c.x + medioX, y: c.y + medioY });
    zonas.push({ a: esquinaA, b: esquinaB });
    // Conos un poco por fuera de las esquinas para no tapar a los jugadores del borde.
    const fuera = radio * 0.9;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const x = (sx < 0 ? esquinaA.x : esquinaB.x) + sx * fuera;
      const y = (sy < 0 ? esquinaA.y : esquinaB.y) + sy * fuera;
      fichas.push({ tipo: "cono", ...dentro({ x, y }), color: ELEMENTOS.cono.color });
    }
    if (plan.balon && posA[0]) ponerBalon(dentro(posA[0]), c);
  }

  // En medio campo solo se ve la mitad que ataca hacia x = largo: si algo cae fuera, campo completo.
  if (vista === "medio") {
    const limite = rectVisible(campo, "medio").x0 + radio * 0.5;
    if (fichas.some((p) => p.x < limite)) {
      vista = "completo";
      avisos.push("He puesto el campo completo para que se vea todo.");
    }
  }

  return { fichas, zonas, vista, avisos };
}
