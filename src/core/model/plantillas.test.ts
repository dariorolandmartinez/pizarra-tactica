import { describe, expect, it } from "vitest";
import type { PizarraEditable } from "./operaciones";
import { crearPaso, crearPizarraVacia, type Elemento, type Pizarra } from "./pizarra";
import {
  archivoDeEjercicio,
  ejercicioDesdeJugada,
  jugadaDesde,
  leerArchivoEjercicio,
  nombreSinChocar,
  recetaSistema,
  sistemaDesde,
} from "./plantillas";

const jugador = (id: string, x: number, y: number): Elemento => ({
  id,
  tipo: "jugador",
  x,
  y,
  rotacion: 0,
  escala: 1,
  color: "#dc2626",
  dorsal: "5",
});

/** F7 con dos jugadores; en el paso 2 el primero se ha movido. */
function ejercicio(): Pizarra {
  const base = crearPizarraVacia("f7", { nombre: "Salida 2-3-1" });
  const paso2 = { ...crearPaso(), posiciones: { a: { x: 30, y: 20 } } };
  return {
    ...base,
    elementos: [jugador("a", 10, 10), jugador("b", 20, 30)],
    flechas: [
      { id: "f", tipo: "pase", desde: { x: 10, y: 10 }, hasta: { x: 20, y: 30 }, color: "#fff" },
    ],
    pasos: [base.pasos[0]!, paso2],
  };
}

describe("plantillas", () => {
  it("un sistema guarda la colocación del paso elegido, sin pasos ni flechas", () => {
    const s = sistemaDesde(ejercicio(), 1, "Mi 2-3-1", 1000);
    expect(s.tipo).toBe("sistema");
    expect(s.datos.pasos).toHaveLength(1);
    expect(s.datos.flechas).toHaveLength(0);
    expect(s.datos.elementos.map((e) => [e.x, e.y])).toEqual([
      [30, 20],
      [20, 30],
    ]);
  });

  it("añadir un sistema pone ids nuevos y escala al campo de destino", () => {
    const s = sistemaDesde(ejercicio(), 0, "Mi 2-3-1", 1000);
    const f11 = crearPizarraVacia("f11");
    const { receta, ids } = recetaSistema(f11, s);
    const copia = structuredClone(f11) as PizarraEditable;
    receta(copia);
    expect(copia.elementos).toHaveLength(2);
    expect(ids).not.toContain("a");
    // 10 m de 60 en F7 = 17,5 m de 105 en F11.
    expect(copia.elementos[0]!.x).toBeCloseTo(17.5);
    expect(copia.elementos[0]!.y).toBeCloseTo(17);
    expect(copia.elementos[0]!.dorsal).toBe("5");
  });

  it("una jugada guarda el ejercicio entero y crea ejercicios nuevos con id propio", () => {
    const doc = ejercicio();
    const j = jugadaDesde(doc, "", 1000);
    expect(j.nombre).toBe("Salida 2-3-1");
    expect(j.datos.pasos).toHaveLength(2);
    expect(j.datos.flechas).toHaveLength(1);
    const nuevo = ejercicioDesdeJugada(j, "Salida para el sábado");
    expect(nuevo.id).not.toBe(doc.id);
    expect(nuevo.id).not.toBe(j.datos.id);
    expect(nuevo.nombre).toBe("Salida para el sábado");
  });

  it("el archivo de un ejercicio vuelve con id nuevo (nunca pisa uno mío)", () => {
    const doc = ejercicio();
    const leido = leerArchivoEjercicio(archivoDeEjercicio(doc, 5));
    expect(leido).not.toBeNull();
    expect(leido!.id).not.toBe(doc.id);
    expect(leido!.nombre).toBe(doc.nombre);
    expect(leido!.pasos).toHaveLength(2);
    // También el ejercicio a secas; y lo que no es un ejercicio, no.
    expect(leerArchivoEjercicio(JSON.stringify(doc))!.id).not.toBe(doc.id);
    expect(leerArchivoEjercicio("no es json")).toBeNull();
    expect(leerArchivoEjercicio(JSON.stringify({ tipo: "otra-cosa" }))).toBeNull();
  });

  it("los nombres repetidos llevan «(importado)»", () => {
    expect(nombreSinChocar("Rondo", ["Salida"])).toBe("Rondo");
    expect(nombreSinChocar("Rondo", ["rondo"])).toBe("Rondo (importado)");
    expect(nombreSinChocar("Rondo", ["Rondo", "Rondo (importado)"])).toBe("Rondo (importado 2)");
  });
});
