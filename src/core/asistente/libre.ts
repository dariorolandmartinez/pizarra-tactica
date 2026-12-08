import { rectVisible } from "../geometry/camaraEditor";
import type { Vec2 } from "../geometry/vec";
import { ELEMENTOS } from "../model/elementos";
import { factorTamano, type Campo, type TipoElemento, type Vista } from "../model/pizarra";
import type { FichaPlan } from "./generar";
import { OBJETOS_LIBRES, colorDeGrupo, type FormaGrupo, type GrupoLibre } from "./plan";

/** Orden de colocación: primero el centro, después lo que rodea y al final el perímetro. */
const ORDEN: readonly FormaGrupo[] = [
  "medio",
  "circulo",
  "fila",
  "enfrentadas",
  "sueltos",
  "alrededor",
  "esquinas",
];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const esJugador = (g: GrupoLibre) => (OBJETOS_LIBRES[g.objeto].tipo === "jugador" ? 1 : 0);

/** Números pseudoaleatorios con semilla: la vista previa no cambia en cada repintado. */
function azar(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Objetos anchos que en una fila se ponen uno al lado del otro (en paralelo). */
const ANCHOS = new Set<TipoElemento>(["escalera", "porteria", "miniPorteria"]);

/**
 * Coloca los grupos del modo libre en el centro de lo que se ve: «en medio» en espiral desde el
 * centro, círculos concéntricos, filas, porterías enfrentadas, «sueltos» repartidos sin pisarse
 * y «alrededor/esquinas» en el perímetro de todo lo anterior.
 */
export function colocarLibre(
  grupos: readonly GrupoLibre[],
  campo: Campo,
  vista: Vista,
): FichaPlan[] {
  const L = campo.largo;
  const W = campo.ancho;
  const f = factorTamano(campo);
  const rect = rectVisible(campo, vista);
  const x0 = Math.max(0, rect.x0);
  const largoVisible = Math.min(L, rect.x1) - x0;
  const c: Vec2 = { x: x0 + largoVisible / 2, y: W / 2 };
  const total = grupos.reduce((s, g) => s + g.cantidad, 0);
  const limite = Math.min(W, largoVisible) * 0.42;
  const R = Math.min(clamp(4 + 2.4 * Math.sqrt(total) * Math.max(f, 0.7), 7, 30), limite);
  const holgura = 0.4 * f;

  const ocupados: { p: Vec2; r: number }[] = [];
  const libre = (p: Vec2, r: number) =>
    ocupados.every((o) => Math.hypot(o.p.x - p.x, o.p.y - p.y) >= o.r + r + holgura);
  const radioDe = (tipo: TipoElemento) =>
    (Math.max(ELEMENTOS[tipo].ancho, ELEMENTOS[tipo].alto) / 2) * f;

  const fichas: FichaPlan[] = [];
  let circulos = 0;
  const orden = grupos
    .map((_, i) => i)
    .sort(
      (a, b) =>
        ORDEN.indexOf(grupos[a]!.forma) - ORDEN.indexOf(grupos[b]!.forma) ||
        // En la misma forma, primero los jugadores (el comodín justo en el centro).
        esJugador(grupos[b]!) - esJugador(grupos[a]!) ||
        a - b,
    );

  for (const gi of orden) {
    const g = grupos[gi]!;
    const o = OBJETOS_LIBRES[g.objeto];
    const r = radioDe(o.tipo);
    const n = Math.max(0, Math.round(g.cantidad));
    const color = colorDeGrupo(g);
    const poner = (p: Vec2, rotacion?: number) => {
      const q = { x: clamp(p.x, r, L - r), y: clamp(p.y, r, W - r) };
      ocupados.push({ p: q, r });
      fichas.push({
        tipo: o.tipo,
        x: q.x,
        y: q.y,
        color,
        ...(g.objeto === "portero" ? { portero: true } : {}),
        ...(rotacion !== undefined ? { rotacion } : {}),
      });
    };

    switch (g.forma) {
      case "medio": {
        // Espiral desde el centro, saltando los huecos ya ocupados.
        // Los jugadores, con algo más de aire para que no se toquen.
        const aire = o.tipo === "jugador" ? 0.7 * f : 0;
        const paso = 2 * (r + aire) + holgura;
        let puestos = 0;
        for (let k = 0; puestos < n && k < 3000; k++) {
          const rad = paso * 0.62 * Math.sqrt(k);
          const ang = k * 2.399963;
          const p = { x: c.x + Math.cos(ang) * rad, y: c.y + Math.sin(ang) * rad };
          if (libre(p, r + aire)) {
            poner(p);
            puestos++;
          }
        }
        for (; puestos < n; puestos++) poner(c);
        break;
      }
      case "circulo": {
        let rc = Math.max(R * 0.7, (n * (2 * r + 0.8 * f)) / (2 * Math.PI));
        // Por fuera de lo que ya hay (p. ej. el comodín y los balones del medio).
        for (const oc of ocupados) {
          rc = Math.max(rc, Math.hypot(oc.p.x - c.x, oc.p.y - c.y) + oc.r + r + 1.5 * f);
        }
        rc += circulos * 0.2 * f;
        circulos++;
        for (let i = 0; i < n; i++) {
          const ang = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, n);
          poner({ x: c.x + Math.cos(ang) * rc, y: c.y + Math.sin(ang) * rc });
        }
        break;
      }
      case "fila": {
        // A lo largo del campo; los objetos anchos (escaleras) uno al lado del otro.
        const enParalelo = ANCHOS.has(o.tipo);
        const tam = enParalelo ? ELEMENTOS[o.tipo].alto * f : 2 * r;
        let paso = Math.max(tam + 1.2 * f, o.tipo === "valla" ? 1.8 * f : 2.4 * f);
        const largo = enParalelo ? W * 0.85 : largoVisible * 0.85;
        if (n > 1 && (n - 1) * paso > largo) paso = largo / (n - 1);
        const puntos = (d: number) =>
          Array.from({ length: n }, (_, i) => {
            const a = (i - (n - 1) / 2) * paso;
            return enParalelo ? { x: c.x + d, y: c.y + a } : { x: c.x + a, y: c.y + d };
          });
        const salto = 2 * r + 2.5 * f;
        let elegidos = puntos(0);
        for (let k = 0; k < 12; k++) {
          const d = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * salto;
          const pts = puntos(d);
          if (pts.every((p) => libre(p, r * 0.7))) {
            elegidos = pts;
            break;
          }
        }
        // Las vallas, atravesadas a la dirección de la fila.
        for (const p of elegidos) poner(p, o.tipo === "valla" ? 90 : undefined);
        break;
      }
      case "enfrentadas": {
        // Una a cada lado del espacio, con la boca hacia el centro.
        const d = R + r + f;
        const lados = n === 1 ? [1] : Array.from({ length: n }, (_, i) => (i % 2 === 0 ? -1 : 1));
        const porLado = {
          "-1": lados.filter((l) => l < 0).length,
          "1": lados.filter((l) => l > 0).length,
        };
        const vistos = { "-1": 0, "1": 0 };
        const sep = ELEMENTOS[o.tipo].ancho * f + 4 * f;
        for (const lado of lados) {
          const k = String(lado) as "-1" | "1";
          const y = c.y + (vistos[k] - (porLado[k] - 1) / 2) * sep;
          vistos[k] += 1;
          poner({ x: c.x + lado * d, y }, lado < 0 ? 270 : 90);
        }
        break;
      }
      case "sueltos": {
        const rnd = azar(1013 + gi * 7919);
        const h = R * 0.85;
        for (let i = 0; i < n; i++) {
          let p: Vec2 = c;
          for (let t = 0; t < 400; t++) {
            p = { x: c.x + (rnd() * 2 - 1) * h, y: c.y + (rnd() * 2 - 1) * h };
            if (libre(p, r)) break;
          }
          poner(p);
        }
        break;
      }
      case "alrededor":
      case "esquinas": {
        // Perímetro de un rectángulo que encierra todo lo colocado: esquinas primero.
        let hx = R;
        let hy = R;
        for (const oc of ocupados) {
          hx = Math.max(hx, Math.abs(oc.p.x - c.x) + oc.r);
          hy = Math.max(hy, Math.abs(oc.p.y - c.y) + oc.r);
        }
        hx = Math.min(hx + r + 0.8 * f, largoVisible / 2 - r);
        hy = Math.min(hy + r + 0.8 * f, W / 2 - r);
        const esquinas: Vec2[] = [
          { x: c.x - hx, y: c.y - hy },
          { x: c.x + hx, y: c.y + hy },
          { x: c.x + hx, y: c.y - hy },
          { x: c.x - hx, y: c.y + hy },
        ];
        if (n <= 4) {
          for (const p of esquinas.slice(0, n)) poner(p);
          break;
        }
        // Esquinas en orden de recorrido y el resto repartido por los lados.
        const recorrido = [esquinas[0]!, esquinas[2]!, esquinas[1]!, esquinas[3]!];
        const extra = n - 4;
        recorrido.forEach((a, s) => {
          poner(a);
          const b = recorrido[(s + 1) % 4]!;
          const m = Math.floor(extra / 4) + (s < extra % 4 ? 1 : 0);
          for (let j = 1; j <= m; j++) {
            const t = j / (m + 1);
            poner({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
          }
        });
        break;
      }
    }
  }
  return fichas;
}
