import { beforeEach, describe, expect, it } from "vitest";
import { PRESETS_JUGADORES } from "@/core/model/elementos";
import { anadirElemento, borrar, crearElemento, desplazar } from "@/core/model/operaciones";
import { crearPizarraVacia } from "@/core/model/pizarra";
import { usePizarra } from "./pizarra";

const azul = PRESETS_JUGADORES[0]!;

describe("historial de la pizarra", () => {
  beforeEach(() => usePizarra.getState().cargar(crearPizarraVacia()));

  it("deshace y rehace 20 acciones seguidas", () => {
    const s = usePizarra.getState;
    for (let i = 0; i < 20; i++) {
      const e = crearElemento(s().doc, azul, { x: i, y: i });
      s().aplicar(anadirElemento(e));
    }
    expect(s().doc.elementos).toHaveLength(20);
    for (let i = 0; i < 20; i++) s().deshacer();
    expect(s().doc.elementos).toHaveLength(0);
    for (let i = 0; i < 20; i++) s().rehacer();
    expect(s().doc.elementos).toHaveLength(20);
    expect(s().doc.elementos.map((e) => e.dorsal)).toEqual(
      Array.from({ length: 20 }, (_, i) => String(i + 1)),
    );
  });

  it("una acción nueva borra lo que se podía rehacer", () => {
    const s = usePizarra.getState;
    const e = crearElemento(s().doc, azul, { x: 1, y: 1 });
    s().aplicar(anadirElemento(e));
    s().aplicar(desplazar([e.id], { x: 5, y: 0 }));
    s().deshacer();
    expect(s().futuro).toHaveLength(1);
    s().aplicar(desplazar([e.id], { x: 0, y: 5 }));
    expect(s().futuro).toHaveLength(0);
    expect(s().doc.elementos[0]).toMatchObject({ x: 1, y: 6 });
  });

  it("la selección se limpia si el objeto deja de existir", () => {
    const s = usePizarra.getState;
    const e = crearElemento(s().doc, azul, { x: 1, y: 1 });
    s().aplicar(anadirElemento(e), e.id);
    expect(s().seleccion).toBe(e.id);
    s().aplicar(borrar([e.id]));
    expect(s().seleccion).toBeNull();
    s().deshacer();
    expect(s().doc.elementos).toHaveLength(1);
  });

  it("las acciones que no cambian nada no ensucian el historial", () => {
    const s = usePizarra.getState;
    s().aplicar(borrar(["no-existe"]));
    expect(s().pasado).toHaveLength(0);
  });
});
