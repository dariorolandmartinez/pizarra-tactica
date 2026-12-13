import { describe, expect, it } from "vitest";
import { duracionTotal, iniciosDeTrozos, tramoEnTrozo, trozoEn } from "./trozos";

describe("parte en varios vídeos", () => {
  const d = [600, 900];
  it("suma duraciones e inicios", () => {
    expect(duracionTotal(d)).toBe(1500);
    expect(iniciosDeTrozos(d)).toEqual([0, 600]);
  });
  it("pasa el tiempo de la parte al vídeo que toca", () => {
    expect(trozoEn(d, 30)).toEqual({ indice: 0, local: 30 });
    expect(trozoEn(d, 600)).toEqual({ indice: 1, local: 0 });
    expect(trozoEn(d, 700)).toEqual({ indice: 1, local: 100 });
    expect(trozoEn(d, 5000)).toEqual({ indice: 1, local: 900 });
    expect(trozoEn([300], 12)).toEqual({ indice: 0, local: 12 });
  });
  it("un clip que cruza de un vídeo a otro se queda en el de la jugada", () => {
    expect(tramoEnTrozo(d, 595, 607, 603)).toEqual({ indice: 1, inicio: 0, fin: 7 });
    expect(tramoEnTrozo(d, 590, 602, 598)).toEqual({ indice: 0, inicio: 590, fin: 600 });
    expect(tramoEnTrozo(d, 692, 704, 700)).toEqual({ indice: 1, inicio: 92, fin: 104 });
  });
});
