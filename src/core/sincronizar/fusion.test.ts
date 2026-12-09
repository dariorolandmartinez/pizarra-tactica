import { describe, expect, it } from "vitest";
import { fusionar, instantaneaVacia, leerInstantanea, type Instantanea } from "./fusion";

const inst = (
  tablas: Instantanea["tablas"],
  borrados: Instantanea["borrados"] = [],
): Instantanea => ({
  ...instantaneaVacia(1),
  tablas,
  borrados,
});

describe("sincronizar entre dispositivos", () => {
  it("junta lo de los dos y gana lo más reciente", () => {
    const movil = inst({
      partidos: [
        { id: "a", rival: "Maracena", actualizado: 10 },
        { id: "b", rival: "Loja", actualizado: 30 },
      ],
    });
    const portatil = inst({
      partidos: [
        { id: "a", rival: "Maracena CF", actualizado: 20 },
        { id: "c", rival: "Baza", actualizado: 5 },
      ],
    });
    const r = fusionar(movil, portatil);
    const porId = new Map(r.tablas.partidos!.map((p) => [p.id, p]));
    expect(porId.get("a")!.rival).toBe("Maracena CF");
    expect([...porId.keys()].sort()).toEqual(["a", "b", "c"]);
    // Es igual en los dos sentidos.
    expect(fusionar(portatil, movil).tablas.partidos!.length).toBe(3);
  });

  it("lo borrado no vuelve y se lleva lo de su partido", () => {
    const movil = inst({ partidos: [], eventos: [] }, [{ tabla: "partidos", id: "a", t: 50 }]);
    const portatil = inst({
      partidos: [{ id: "a", rival: "Maracena", actualizado: 20 }],
      eventos: [
        { id: "e1", partidoId: "a", actualizado: 21 },
        { id: "e2", partidoId: "z", actualizado: 22 },
      ],
    });
    const r = fusionar(movil, portatil);
    expect(r.tablas.partidos).toEqual([]);
    expect(r.tablas.eventos!.map((e) => e.id)).toEqual(["e2"]);
    // Si se vuelve a cambiar después del borrado, sí se queda.
    const vuelta = fusionar(movil, inst({ partidos: [{ id: "a", actualizado: 60 }] }));
    expect(vuelta.tablas.partidos!.map((p) => p.id)).toEqual(["a"]);
  });

  it("los ejercicios usan su fecha de modificación y se lee de un archivo", () => {
    const r = fusionar(
      inst({ pizarras: [{ id: "p", modificada: 5, nombre: "viejo" }] }),
      inst({ pizarras: [{ id: "p", modificada: 9, nombre: "nuevo" }] }),
    );
    expect(r.tablas.pizarras![0]!.nombre).toBe("nuevo");
    expect(leerInstantanea(JSON.stringify(r))?.tablas.pizarras?.[0]?.nombre).toBe("nuevo");
    expect(leerInstantanea("{}")).toBeNull();
  });
});
