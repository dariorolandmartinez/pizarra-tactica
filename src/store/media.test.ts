import { describe, expect, it } from "vitest";
import { tipoDeArchivo } from "./media";

describe("tipoDeArchivo", () => {
  it("reconoce vídeos e imágenes por tipo o por extensión", () => {
    expect(tipoDeArchivo({ type: "video/mp4", name: "x" })).toBe("video");
    expect(tipoDeArchivo({ type: "", name: "clip.MOV" })).toBe("video");
    expect(tipoDeArchivo({ type: "image/jpeg", name: "foto" })).toBe("imagen");
    expect(tipoDeArchivo({ type: "application/pdf", name: "doc.pdf" })).toBeNull();
  });
});
