import { describe, expect, it } from "vitest";
import { anchoTexto, DocumentoPdf, envolver } from "./pdf";

const texto = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");

describe("PDF mínimo", () => {
  it("mide y parte el texto con los anchos de Helvetica", () => {
    expect(anchoTexto("aaaa", 10)).toBeCloseTo(22.24);
    expect(anchoTexto("á", 10)).toBeCloseTo(anchoTexto("a", 10));
    expect(anchoTexto("AB", 10, true)).toBeGreaterThan(anchoTexto("AB", 10) - 0.01);
    const lineas = envolver("uno dos tres cuatro cinco seis siete", 60, 10);
    expect(lineas.length).toBeGreaterThan(1);
    expect(lineas.every((l) => anchoTexto(l, 10) <= 60)).toBe(true);
    expect(envolver("a\nb", 100, 10)).toEqual(["a", "b"]);
  });

  it("escribe un PDF válido: cabecera, objetos, tabla de referencias y acentos en WinAnsi", () => {
    const pdf = new DocumentoPdf();
    pdf.texto(40, 40, "Sesión del martes: ¿salida de balón? (con «presión») ñ", {
      tam: 14,
      negrita: true,
    });
    pdf.rect(40, 80, 100, 20, [0.9, 0.9, 0.9]);
    pdf.linea(40, 110, 200, 110, [0, 0, 0]);
    pdf.imagen(
      { datos: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), ancho: 2, alto: 1 },
      40,
      120,
      100,
      50,
    );
    pdf.nuevaPagina();
    pdf.texto(40, 40, "Página 2");
    const b = pdf.bytes();
    const s = texto(b);
    expect(s.startsWith("%PDF-1.4")).toBe(true);
    expect(s.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(s).toContain("/Count 2");
    expect(s).toContain("/Filter /DCTDecode");
    // «ó» = 0363 y «ñ» = 0361 en octal; los paréntesis van escapados.
    expect(s).toContain("Sesi\\363n");
    expect(s).toContain("\\361");
    expect(s).toContain("\\(con");
    // La tabla de referencias apunta al principio de cada objeto.
    const inicio = Number(/startxref\n(\d+)/.exec(s)![1]);
    expect(s.slice(inicio, inicio + 4)).toBe("xref");
    const filas = s
      .slice(inicio)
      .split("\n")
      .slice(3)
      .filter((l) => / n $/.test(l));
    filas.forEach((f, i) => {
      const o = Number(f.slice(0, 10));
      expect(s.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
    });
  });
});
