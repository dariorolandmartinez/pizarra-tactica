import { describe, expect, it } from "vitest";
import { avisoIOS, esIOS } from "./plataforma";

const iphone = {
  userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15",
  plataforma: "iPhone",
  toques: 5,
};
const ipad = {
  userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
  plataforma: "MacIntel",
  toques: 5,
};
const mac = { ...ipad, toques: 0 };
const android = {
  userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7)",
  plataforma: "Linux armv8l",
  toques: 5,
};

describe("plataforma", () => {
  it("reconoce iPhone y iPad (también el que dice ser un Mac)", () => {
    expect(esIOS(iphone)).toBe(true);
    expect(esIOS(ipad)).toBe(true);
    expect(esIOS(mac)).toBe(false);
    expect(esIOS(android)).toBe(false);
  });

  it("en iPhone avisa de hacer copia antes de instalar y de cargarla en la app instalada", () => {
    expect(avisoIOS({ ...iphone, instalada: false }, true)).toBe("copia-antes-de-instalar");
    expect(avisoIOS({ ...iphone, instalada: false }, false)).toBeNull();
    expect(avisoIOS({ ...iphone, instalada: true }, false)).toBe("cargar-copia");
    expect(avisoIOS({ ...iphone, instalada: true }, true)).toBeNull();
    expect(avisoIOS({ ...android, instalada: true }, false)).toBeNull();
  });
});
