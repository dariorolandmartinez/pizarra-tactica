import { describe, expect, it } from "vitest";
import { rectVisible } from "../geometry/camaraEditor";
import { crearCampo, crearPizarraVacia } from "../model/pizarra";
import { crearElemento } from "../model/operaciones";
import { presetPorId } from "../model/elementos";
import { previsualizar, recetaAsistente } from "./aplicar";
import { colocar } from "./generar";
import { interpretar, normalizar } from "./interpretar";
import {
  lineasDe,
  planPorDefecto,
  resumirPlan,
  sistemaAuto,
  sistemaValido,
  sistemasPara,
  type PlanAsistente,
} from "./plan";

const F7 = crearCampo("f7");
const F11 = crearCampo("f11");

const jugadores = (c: ReturnType<typeof colocar>, eq?: "propio" | "rival") =>
  c.fichas.filter((f) => f.tipo === "jugador" && (!eq || f.equipo === eq));

describe("sistemas", () => {
  it("ofrece sistemas habituales de fútbol 7 y fútbol 11", () => {
    expect(sistemaAuto(6)).toEqual([2, 3, 1]);
    expect(sistemaAuto(10)).toEqual([4, 4, 2]);
    expect(sistemasPara(6).map((s) => s.join("-"))).toContain("3-2-1");
    expect(sistemaAuto(13)).toEqual([4, 4, 4, 1]);
  });

  it("solo acepta un sistema si suma los jugadores", () => {
    expect(sistemaValido([2, 3, 1], 6)).toBe(true);
    expect(sistemaValido([2, 3, 1], 7)).toBe(false);
    expect(lineasDe({ jugadores: 7, sistema: [2, 3, 1], portero: true, color: "#000000" })).toEqual(
      [3, 3, 1],
    );
  });
});

describe("colocar", () => {
  it("salida de balón en F7: 2-3-1 con portero y 5 rivales a pares, en medio campo", () => {
    const plan = planPorDefecto("salida", F7);
    plan.rival.jugadores = 5;
    const c = colocar(plan, F7);
    expect(jugadores(c, "propio")).toHaveLength(7);
    expect(jugadores(c, "rival")).toHaveLength(5);
    expect(c.fichas.filter((f) => f.tipo === "balon")).toHaveLength(1);
    expect(c.vista).toBe("medio");
    // Todo dentro de la mitad que se ve.
    const x0 = rectVisible(F7, "medio").x0;
    for (const f of c.fichas) expect(f.x).toBeGreaterThan(x0);
    // Cada rival está pegado a un jugador de mi equipo.
    const mios = jugadores(c, "propio");
    for (const r of jugadores(c, "rival")) {
      const d = Math.min(...mios.map((m) => Math.hypot(m.x - r.x, m.y - r.y)));
      expect(d).toBeLessThan(4);
    }
    // El delantero (el más adelantado) es el que queda libre.
    const delantero = [...mios].sort((a, b) => a.x - b.x)[0]!;
    const marcado = jugadores(c, "rival").some(
      (r) => Math.hypot(r.x - delantero.x, r.y - delantero.y) < 4,
    );
    expect(marcado).toBe(false);
  });

  it("en campo completo mi equipo defiende la portería de la izquierda", () => {
    const plan = planPorDefecto("salida", F7);
    plan.vista = "completo";
    const c = colocar(plan, F7);
    const portero = c.fichas.find((f) => f.portero && f.equipo === "propio")!;
    expect(portero.x).toBeLessThan(5);
  });

  it("si el rival en bloque bajo no cabe en medio campo, pasa a campo completo", () => {
    const plan = planPorDefecto("salida", F7);
    plan.defensa = "sistema";
    plan.bloque = "bajo";
    const c = colocar(plan, F7);
    expect(c.vista).toBe("completo");
    expect(c.avisos.length).toBe(1);
  });

  it("presión alta: el rival sale desde su portero y mi equipo marca a pares", () => {
    const c = colocar(planPorDefecto("presion", F7), F7);
    const porteroRival = c.fichas.find((f) => f.portero)!;
    expect(porteroRival.equipo).toBe("rival");
    expect(porteroRival.x).toBeGreaterThan(55);
    expect(jugadores(c, "propio")).toHaveLength(6);
  });

  it("ataque contra defensa: los atacantes cerca del área y los defensores con portero", () => {
    const c = colocar(planPorDefecto("ataque", F7), F7);
    expect(jugadores(c, "propio")).toHaveLength(4);
    expect(jugadores(c, "rival")).toHaveLength(4);
    for (const f of jugadores(c, "propio")) expect(f.x).toBeGreaterThan(30);
  });

  it("partido de fútbol 11: dos 4-4-2 con portero en campo completo", () => {
    const c = colocar(planPorDefecto("partido", F11), F11);
    expect(jugadores(c)).toHaveLength(22);
    expect(c.vista).toBe("completo");
    for (const f of jugadores(c, "propio")) expect(f.x).toBeLessThan(105 / 2);
    for (const f of jugadores(c, "rival")) expect(f.x).toBeGreaterThan(105 / 2);
  });

  it("rondo 4 contra 2: cuatro fuera, dos dentro, conos y espacio marcado", () => {
    const c = colocar(planPorDefecto("rondo", F7), F7);
    expect(jugadores(c, "propio")).toHaveLength(4);
    expect(jugadores(c, "rival")).toHaveLength(2);
    expect(c.fichas.filter((f) => f.tipo === "cono")).toHaveLength(4);
    expect(c.zonas).toHaveLength(1);
    const { a, b } = c.zonas[0]!;
    for (const r of jugadores(c, "rival")) {
      expect(r.x).toBeGreaterThan(a.x);
      expect(r.x).toBeLessThan(b.x);
    }
  });

  it("nada se sale del campo", () => {
    for (const s of ["salida", "presion", "ataque", "partido", "rondo", "posesion"] as const) {
      for (const campo of [F7, F11, crearCampo("libre", { largo: 30, ancho: 20 })]) {
        const plan = planPorDefecto(s, campo);
        plan.propio.jugadores = 10;
        plan.rival.jugadores = 10;
        for (const f of colocar(plan, campo).fichas) {
          expect(f.x).toBeGreaterThanOrEqual(0);
          expect(f.x).toBeLessThanOrEqual(campo.largo);
          expect(f.y).toBeGreaterThanOrEqual(0);
          expect(f.y).toBeLessThanOrEqual(campo.ancho);
        }
      }
    }
  });
});

describe("aplicar", () => {
  it("coloca con dorsales (portero 1, campo desde 2) en una sola receta", () => {
    const doc = crearPizarraVacia("f7");
    const nuevo = previsualizar(doc, planPorDefecto("salida", F7), false);
    const azules = nuevo.elementos.filter((e) => e.color === "#1d4ed8");
    expect(azules.map((e) => e.dorsal)).toEqual(["2", "3", "4", "5", "6", "7"]);
    const portero = nuevo.elementos.find((e) => e.color === "#16a34a");
    expect(portero?.dorsal).toBe("1");
    expect(doc.elementos).toHaveLength(0);
  });

  it("añadir no repite dorsales y empezar de cero quita lo que había", () => {
    const vacia = crearPizarraVacia("f7");
    const uno = {
      ...vacia,
      elementos: [crearElemento(vacia, presetPorId("azul")!, { x: 10, y: 10 })],
    };
    const doc = {
      ...uno,
      elementos: [...uno.elementos, crearElemento(uno, presetPorId("azul")!, { x: 12, y: 10 })],
    };
    const plan = planPorDefecto("rondo", F7);
    const sumado = previsualizar(doc, plan, false);
    const dorsales = sumado.elementos.filter((e) => e.color === "#1d4ed8").map((e) => e.dorsal);
    expect(new Set(dorsales).size).toBe(dorsales.length);
    const deCero = previsualizar(doc, plan, true);
    expect(deCero.elementos.filter((e) => e.color === "#1d4ed8")).toHaveLength(4);
  });

  it("cambia el campo y la vista si el plan lo pide", () => {
    const doc = crearPizarraVacia("f7");
    const plan = planPorDefecto("partido", F11);
    plan.campo = "f11";
    const { receta } = recetaAsistente(doc, plan, true);
    const copia = structuredClone(doc);
    receta(copia as never);
    expect(copia.campo.tipo).toBe("f11");
    expect(copia.vista).toBe("completo");
  });
});

describe("interpretar", () => {
  const base = planPorDefecto("salida", F7);
  const leer = (t: string, b: PlanAsistente = base) => interpretar(t, b, F7);

  it("entiende la frase de ejemplo de Darío", () => {
    const { plan, entendido } = leer(
      "Quiero que me coloques 7 jugadores en una 2-3-1 en el medio campo y que le estén haciendo la presión 5 jugadores a pares",
    );
    expect(entendido).toBe(true);
    expect(plan.situacion).toBe("salida");
    expect(plan.propio).toMatchObject({ jugadores: 6, sistema: [2, 3, 1], portero: true });
    expect(plan.rival).toMatchObject({ jugadores: 5, portero: false });
    expect(plan.defensa).toBe("pares");
    expect(plan.vista).toBe("medio");
  });

  it("números en letra y sin tildes", () => {
    const { plan } = leer("siete en 3-2-1 y cinco presionando al hombre");
    expect(plan.propio).toMatchObject({ jugadores: 6, sistema: [3, 2, 1], portero: true });
    expect(plan.rival.jugadores).toBe(5);
    expect(plan.defensa).toBe("pares");
  });

  it("el 1 inicial de «1-2-3-1» es el portero", () => {
    const { plan } = leer("salida de balón en 1-2-3-1");
    expect(plan.propio).toMatchObject({ jugadores: 6, sistema: [2, 3, 1], portero: true });
  });

  it("rondo 5 contra 2 y rondo 4x2", () => {
    expect(leer("rondo 5 contra 2").plan).toMatchObject({
      situacion: "rondo",
      propio: { jugadores: 5 },
      rival: { jugadores: 2 },
    });
    expect(leer("un rondo de 4x2").plan.rival.jugadores).toBe(2);
  });

  it("presionados y presionadores en cualquier orden", () => {
    const { plan } = leer("5 presionando a 7 jugadores en 2-3-1");
    expect(plan.propio).toMatchObject({ jugadores: 6, sistema: [2, 3, 1] });
    expect(plan.rival.jugadores).toBe(5);
  });

  it("ataque contra defensa con portero", () => {
    const { plan } = leer("ataque 4 contra 3 y portero");
    expect(plan.situacion).toBe("ataque");
    expect(plan.propio.jugadores).toBe(4);
    expect(plan.rival).toMatchObject({ jugadores: 3, portero: true });
  });

  it("presión alta de mi equipo y rival en sistema", () => {
    const p1 = leer("presionamos su salida, ellos en 3-2-1").plan;
    expect(p1.situacion).toBe("presion");
    expect(p1.rival.sistema).toEqual([3, 2, 1]);
    const p2 = leer("salida de balón contra un 3-3 en bloque medio").plan;
    expect(p2.defensa).toBe("sistema");
    expect(p2.bloque).toBe("medio");
    expect(p2.rival.sistema).toEqual([3, 3]);
  });

  it("partido de fútbol 11 en 4-3-3 contra 4-4-2", () => {
    const { plan } = leer("partido de fútbol 11, nosotros 4-3-3 y el rival 4-4-2");
    expect(plan.campo).toBe("f11");
    expect(plan.propio.sistema).toEqual([4, 3, 3]);
    expect(plan.rival.sistema).toEqual([4, 4, 2]);
  });

  it("colores por equipo", () => {
    const { plan } = leer("6 rojos contra 4 amarillos");
    expect(plan.propio.color).toBe("#dc2626");
    expect(plan.rival.color).toBe("#facc15");
  });

  it("no confunde metros con jugadores", () => {
    const { plan } = leer("rondo 4 contra 2 en 12 metros");
    expect(plan.propio.jugadores).toBe(4);
    expect(plan.rival.jugadores).toBe(2);
  });

  it("si no entiende nada lo dice y no cambia el plan", () => {
    const r = leer("hola qué tal");
    expect(r.entendido).toBe(false);
    expect(r.plan).toEqual(base);
  });

  it("normaliza tildes, mayúsculas y guiones largos", () => {
    expect(normalizar("Presión  2 – 3 – 1")).toBe("presion 2-3-1");
  });

  it("resume el plan en una línea", () => {
    expect(resumirPlan(leer("7 en 2-3-1 y 5 a pares en medio campo").plan)).toBe(
      "Salida de balón · Mi equipo: 6 + portero en 2-3-1 · Rival: 5 a pares · Medio campo",
    );
  });
});

describe("modo libre", () => {
  const base = planPorDefecto("salida", F7);
  const leer = (t: string) => interpretar(t, base, F7);

  it("entiende el ejemplo de Darío (y une el grupo dicho dos veces)", () => {
    const { plan, entendido } = leer(
      "Ponme 5 jugadores sueltos en el campo, con 4 conos alrededor, 3 balones en medio, 5 jugadores de color rojo y uno de color verde que va a ser el comodín justo en el medio",
    );
    expect(entendido).toBe(true);
    expect(plan.situacion).toBe("libre");
    expect(plan.grupos).toEqual([
      { objeto: "jugador", cantidad: 5, forma: "sueltos", color: "#dc2626" },
      { objeto: "cono", cantidad: 4, forma: "alrededor" },
      { objeto: "balon", cantidad: 3, forma: "medio" },
      { objeto: "comodin", cantidad: 1, forma: "medio", color: "#16a34a" },
    ]);
  });

  it("dictado sin comas", () => {
    const { plan } = leer(
      "5 jugadores rojos sueltos 4 conos alrededor 3 balones en medio y un comodín verde en el medio",
    );
    expect(plan.grupos.map((g) => `${g.cantidad} ${g.objeto} ${g.forma}`)).toEqual([
      "5 jugador sueltos",
      "4 cono alrededor",
      "3 balon medio",
      "1 comodin medio",
    ]);
  });

  it("5 jugadores en círculo con un comodín dentro", () => {
    const { plan } = leer("5 jugadores en círculo y un comodín en el medio");
    expect(plan.grupos).toEqual([
      { objeto: "jugador", cantidad: 5, forma: "circulo", color: "#1d4ed8" },
      { objeto: "comodin", cantidad: 1, forma: "medio" },
    ]);
  });

  it("material con sus formas por defecto y en letra", () => {
    const { plan } = leer("seis picas, dos mini porterías y unas vallas");
    expect(plan.grupos).toEqual([
      { objeto: "pica", cantidad: 6, forma: "fila" },
      { objeto: "miniPorteria", cantidad: 2, forma: "enfrentadas" },
      { objeto: "valla", cantidad: 4, forma: "fila" },
    ]);
  });

  it("dos equipos de colores sin decir color al segundo", () => {
    const { plan } = leer("4 rojos sueltos y 4 jugadores sueltos con 2 balones");
    expect(plan.grupos.map((g) => g.color)).toEqual(["#dc2626", "#1d4ed8", undefined]);
  });

  it("partiendo de «Libre»: equipos sueltos, salida o partido según la frase", () => {
    const libre = planPorDefecto("libre", F7);
    const l = (t: string) => interpretar(t, libre, F7).plan;
    expect(l("5 contra 3").grupos.map((g) => [g.cantidad, g.color])).toEqual([
      [5, "#1d4ed8"],
      [3, "#dc2626"],
    ]);
    expect(l("7 en 2-3-1 y 5 presionando a pares").situacion).toBe("salida");
    expect(l("7 en 2-3-1").situacion).toBe("salida");
    expect(l("3-2-1 contra 2-3-1").situacion).toBe("partido");
  });

  it("no se activa con frases de equipos", () => {
    expect(leer("7 en 2-3-1 y 5 presionando a pares").plan.situacion).toBe("salida");
    expect(leer("rondo 4 contra 2").plan.situacion).toBe("rondo");
  });

  it("coloca sin pisarse: comodín y balones en el centro, círculo alrededor, conos por fuera", () => {
    const plan = planPorDefecto("libre", F7);
    plan.grupos = [
      { objeto: "jugador", cantidad: 6, forma: "circulo", color: "#dc2626" },
      { objeto: "cono", cantidad: 4, forma: "alrededor" },
      { objeto: "balon", cantidad: 3, forma: "medio" },
      { objeto: "comodin", cantidad: 1, forma: "medio", color: "#16a34a" },
    ];
    const c = colocar(plan, F7);
    expect(c.fichas).toHaveLength(14);
    const centro = { x: (rectVisible(F7, "medio").x0 + 60) / 2, y: 20 };
    const d = (p: { x: number; y: number }) => Math.hypot(p.x - centro.x, p.y - centro.y);
    const comodin = c.fichas.find((f) => f.color === "#16a34a")!;
    const rojos = c.fichas.filter((f) => f.color === "#dc2626");
    const conos = c.fichas.filter((f) => f.tipo === "cono");
    expect(d(comodin)).toBeLessThan(3);
    for (const r of rojos) expect(d(r)).toBeGreaterThan(d(comodin) + 2);
    const maxRojo = Math.max(...rojos.map(d));
    for (const k of conos) expect(d(k)).toBeGreaterThan(maxRojo);
    // Nada se pisa.
    for (let i = 0; i < c.fichas.length; i++) {
      for (let j = i + 1; j < c.fichas.length; j++) {
        const a = c.fichas[i]!;
        const b = c.fichas[j]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1);
      }
    }
  });

  it("porterías enfrentadas mirando al centro", () => {
    const plan = planPorDefecto("libre", F7);
    plan.grupos = [{ objeto: "miniPorteria", cantidad: 2, forma: "enfrentadas" }];
    const [a, b] = colocar(plan, F7).fichas;
    expect(a!.x).toBeLessThan(b!.x);
    expect(a!.rotacion).toBe(270);
    expect(b!.rotacion).toBe(90);
  });

  it("resume los grupos", () => {
    const plan = planPorDefecto("libre", F7);
    plan.grupos = [
      { objeto: "jugador", cantidad: 5, forma: "circulo", color: "#dc2626" },
      { objeto: "pica", cantidad: 1, forma: "fila", color: "#dc2626" },
    ];
    expect(resumirPlan(plan)).toBe(
      "Libre · 5 jugadores rojos en círculo · 1 pica roja en fila · Medio campo",
    );
  });
});
