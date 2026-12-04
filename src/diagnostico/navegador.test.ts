import { describe, expect, it } from "vitest";
import { describirNavegador } from "./navegador";

const UA_ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
const UA_EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.3595.53";
const UA_IPAD =
  "Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

describe("describirNavegador", () => {
  it("usa los Client Hints cuando existen (versión completa y modelo)", () => {
    const info = describirNavegador(UA_ANDROID, {
      platform: "Android",
      platformVersion: "14.0.0",
      model: "TB350FU",
      fullVersionList: [
        { brand: "Not_A Brand", version: "99.0.0.0" },
        { brand: "Chromium", version: "142.0.7444.59" },
        { brand: "Google Chrome", version: "142.0.7444.59" },
      ],
    });
    expect(info).toEqual({
      nombre: "Google Chrome",
      version: "142.0.7444.59",
      sistema: "Android 14.0.0",
      modelo: "TB350FU",
    });
  });

  it("sin Client Hints interpreta el user agent de Chrome Android", () => {
    expect(describirNavegador(UA_ANDROID)).toEqual({
      nombre: "Chrome",
      version: "142.0.0.0",
      sistema: "Android 10",
      modelo: null,
    });
  });

  it("reconoce Edge antes que Chrome", () => {
    const info = describirNavegador(UA_EDGE);
    expect(info.nombre).toBe("Microsoft Edge");
    expect(info.sistema).toBe("Windows");
  });

  it("reconoce Safari en iPad", () => {
    const info = describirNavegador(UA_IPAD);
    expect(info.nombre).toBe("Safari");
    expect(info.version).toBe("18.1");
    expect(info.sistema).toBe("iOS 18.1");
  });
});
