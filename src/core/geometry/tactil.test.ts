import { describe, expect, it } from "vitest";
import { holgurasTactiles } from "./tactil";

describe("holgurasTactiles", () => {
  it("una ficha sola recibe la holgura completa", () => {
    expect(holgurasTactiles([{ id: "a", x: 0, y: 0 }], 4).get("a")).toBe(4);
  });

  it("dos fichas juntas se reparten la distancia sin pisarse", () => {
    const h = holgurasTactiles(
      [
        { id: "a", x: 0, y: 0 },
        { id: "b", x: 3, y: 0 },
        { id: "c", x: 50, y: 0 },
      ],
      4,
    );
    expect(h.get("a")).toBe(1.5);
    expect(h.get("b")).toBe(1.5);
    expect(h.get("c")).toBe(4);
  });
});
