import { describe, expect, it } from "vitest";
import { crearPizarraVacia, type Elemento, type Pizarra } from "../model/pizarra";
import {
  anadirEjercicios,
  cambiarEjercicio,
  conteoDeEjercicio,
  conteoNecesario,
  crearSesion,
  minutosTotales,
  moverEjercicio,
  quitarEjercicio,
  textoConteo,
  textoMinutos,
} from "./sesion";

const el = (tipo: Elemento["tipo"], color = "#ffffff"): Elemento => ({
  id: Math.random().toString(36).slice(2),
  tipo,
  x: 1,
  y: 1,
  rotacion: 0,
  escala: 1,
  color,
});
const ejercicio = (nombre: string, elementos: Elemento[]): Pizarra => ({
  ...crearPizarraVacia("f7", { nombre }),
  elementos,
});

const rondo = ejercicio("Rondo", [
  ...Array.from({ length: 4 }, () => el("jugador", "#dc2626")),
  ...Array.from({ length: 2 }, () => el("jugador", "#1d4ed8")),
  ...Array.from({ length: 4 }, () => el("cono")),
  el("balon"),
]);
const partido = ejercicio("Partido 5c5", [
  ...Array.from({ length: 5 }, () => el("jugador", "#dc2626")),
  ...Array.from({ length: 5 }, () => el("jugador", "#1d4ed8")),
  el("miniPorteria"),
  el("miniPorteria"),
  el("balon"),
]);

describe("sesiones de entrenamiento", () => {
  it("material de un ejercicio contado en su dibujo", () => {
    expect(textoConteo(conteoDeEjercicio(rondo))).toBe(
      "4 petos rojos, 2 petos azules, 1 balón, 4 conos",
    );
  });

  it("material de la sesión: el máximo de cada cosa, no la suma", () => {
    const c = conteoNecesario([rondo, partido]);
    expect(textoConteo(c)).toBe(
      "5 petos rojos, 5 petos azules, 1 balón, 4 conos, 2 mini porterías",
    );
  });

  it("añadir, cambiar, mover, quitar y el tiempo total", () => {
    let s = crearSesion({ titulo: "Martes", equipo: "Alevín A", jugadores: 12 }, 100);
    s = anadirEjercicios(s, [rondo, partido], 200);
    expect(s.ejercicios.map((e) => e.ejercicioId)).toEqual([rondo.id, partido.id]);
    expect(s.ejercicios[0]!.material).toBe("4 petos rojos, 2 petos azules, 1 balón, 4 conos");
    expect(minutosTotales(s)).toBe(30);
    s = cambiarEjercicio(s, 1, { minutos: 25, consignas: "Juego rápido" }, 300);
    expect(minutosTotales(s)).toBe(40);
    s = moverEjercicio(s, 1, -1, 400);
    expect(s.ejercicios[0]!.ejercicioId).toBe(partido.id);
    expect(s.ejercicios[0]!.consignas).toBe("Juego rápido");
    expect(moverEjercicio(s, 0, -1, 500)).toBe(s);
    s = quitarEjercicio(s, 0, 600);
    expect(s.ejercicios).toHaveLength(1);
    expect(s.actualizado).toBe(600);
  });

  it("minutos en texto", () => {
    expect(textoMinutos(45)).toBe("45 min");
    expect(textoMinutos(60)).toBe("1 h");
    expect(textoMinutos(75)).toBe("1 h 15 min");
  });
});

describe("PDF de la sesión", () => {
  it("cabecera, ejercicios con su dibujo y pie en cada página", async () => {
    const { pdfDeSesion, fechaLarga } = await import("./pdfSesion");
    let s = crearSesion(
      {
        titulo: "Martes · salida de balón",
        fecha: new Date(2026, 11, 22).getTime(),
        equipo: "Alevín A",
        jugadores: 12,
        objetivo: "Salir jugando ante presión alta",
      },
      100,
    );
    s = anadirEjercicios(s, [rondo, partido, rondo, partido], 200);
    const imagen = { datos: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), ancho: 1600, alto: 1000 };
    const bytes = pdfDeSesion(
      s,
      s.ejercicios.map((e, i) => ({
        ...e,
        nombre: `Ejercicio ${i + 1}`,
        descripcion: "Posesión y salida rápida tras robo.",
        imagen,
      })),
      "5 petos rojos, 4 conos",
    );
    const t = Array.from(bytes, (c) => String.fromCharCode(c)).join("");
    expect(fechaLarga(new Date(2026, 11, 22).getTime())).toBe("martes, 22 de diciembre de 2026");
    expect(t).toContain("Alev\\355n A");
    // 4 ejercicios con dibujo grande: más de una página, y el pie dice cuántas.
    const paginas = Number(/\/Count (\d+)/.exec(t)![1]);
    expect(paginas).toBeGreaterThan(1);
    expect(t).toContain(`P\\341gina ${paginas} de ${paginas}`);
    expect((t.match(/\/Subtype \/Image/g) ?? []).length).toBe(4);
  });
});
