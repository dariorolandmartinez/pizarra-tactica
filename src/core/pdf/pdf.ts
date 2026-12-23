/**
 * Generador de PDF mínimo y sin dependencias: páginas A4, texto con las fuentes estándar
 * Helvetica y Helvetica-Bold (codificación WinAnsi: acentos, ñ, ¿, ¡, «», €…), rectángulos,
 * líneas e imágenes JPEG. Coordenadas en puntos desde la esquina SUPERIOR izquierda.
 */
export const A4 = { ancho: 595.28, alto: 841.89 } as const;

export interface ImagenPdf {
  readonly datos: Uint8Array;
  /** Píxeles de la imagen JPEG. */
  readonly ancho: number;
  readonly alto: number;
}

export interface EstiloTexto {
  readonly tam?: number;
  readonly negrita?: boolean;
  /** Color RGB 0–1. */
  readonly color?: readonly [number, number, number];
}

// Anchos (milésimas del tamaño) de los caracteres 32–126 de Helvetica y Helvetica-Bold.
const ANCHOS: Record<"normal" | "negrita", number[]> = {
  normal: [
    278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
    556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667,
    611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
    667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500,
    222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
  ],
  negrita: [
    278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556,
    556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667,
    611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667,
    667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556,
    278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
  ],
};
const ESPECIALES: Record<string, [number, number]> = {
  // carácter: [código WinAnsi, ancho]
  "€": [0x80, 556],
  "‚": [0x82, 222],
  "„": [0x84, 333],
  "…": [0x85, 1000],
  "‘": [0x91, 222],
  "’": [0x92, 222],
  "“": [0x93, 333],
  "”": [0x94, 333],
  "•": [0x95, 350],
  "–": [0x96, 556],
  "—": [0x97, 1000],
};

/** Código WinAnsi de un carácter (o «?» si no existe en la fuente estándar). */
function codigo(c: string): number {
  const especial = ESPECIALES[c];
  if (especial) return especial[0];
  const n = c.codePointAt(0) ?? 63;
  return (n >= 32 && n <= 126) || (n >= 160 && n <= 255) ? n : 63;
}

function anchoCaracter(c: string, negrita: boolean): number {
  const especial = ESPECIALES[c];
  if (especial) return especial[1];
  const n = c.codePointAt(0) ?? 63;
  const tabla = ANCHOS[negrita ? "negrita" : "normal"];
  if (n >= 32 && n <= 126) return tabla[n - 32]!;
  // Letras con tilde: como su letra base («á» como «a»).
  const base = c.normalize("NFD")[0] ?? "?";
  const b = base.codePointAt(0) ?? 63;
  if (b >= 32 && b <= 126 && base !== c) return tabla[b - 32]!;
  if ("¿¡«»ºª·".includes(c))
    return { "¿": 611, "¡": 333, "«": 556, "»": 556, º: 365, ª: 370, "·": 278 }[c]!;
  return 556;
}

/** Ancho de un texto en puntos. */
export function anchoTexto(texto: string, tam: number, negrita = false): number {
  let total = 0;
  for (const c of texto) total += anchoCaracter(c, negrita);
  return (total * tam) / 1000;
}

/** Parte un texto en líneas que caben en `ancho` (respeta los saltos de línea). */
export function envolver(texto: string, ancho: number, tam: number, negrita = false): string[] {
  const lineas: string[] = [];
  for (const parrafo of texto.split(/\r?\n/)) {
    let actual = "";
    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (anchoTexto(prueba, tam, negrita) <= ancho || !actual) {
        actual = prueba;
      } else {
        lineas.push(actual);
        actual = palabra;
      }
    }
    lineas.push(actual);
  }
  return lineas;
}

function cadenaPdf(texto: string): string {
  let s = "";
  for (const c of texto) {
    const n = codigo(c);
    const ch = String.fromCharCode(n);
    s += ch === "(" || ch === ")" || ch === "\\" ? `\\${ch}` : n > 126 ? `\\${n.toString(8)}` : ch;
  }
  return `(${s})`;
}

const num = (n: number) => (Math.round(n * 100) / 100).toString();

export class DocumentoPdf {
  private paginas: string[][] = [];
  private imagenes: ImagenPdf[] = [];

  constructor() {
    this.nuevaPagina();
  }

  get numeroPaginas(): number {
    return this.paginas.length;
  }

  nuevaPagina(): void {
    this.paginas.push([]);
  }

  private get ops(): string[] {
    return this.paginas[this.paginas.length - 1]!;
  }

  /** Escribe en la página `pagina` (por defecto la última). */
  texto(x: number, y: number, texto: string, estilo: EstiloTexto = {}, pagina?: number): void {
    const tam = estilo.tam ?? 10;
    const [r, g, b] = estilo.color ?? [0, 0, 0];
    const destino = pagina === undefined ? this.ops : this.paginas[pagina]!;
    destino.push(
      `BT ${num(r)} ${num(g)} ${num(b)} rg /${estilo.negrita ? "F2" : "F1"} ${num(tam)} Tf ` +
        `${num(x)} ${num(A4.alto - y - tam)} Td ${cadenaPdf(texto)} Tj ET`,
    );
  }

  rect(
    x: number,
    y: number,
    ancho: number,
    alto: number,
    color: readonly [number, number, number],
  ): void {
    this.ops.push(
      `${num(color[0])} ${num(color[1])} ${num(color[2])} rg ${num(x)} ${num(A4.alto - y - alto)} ${num(ancho)} ${num(alto)} re f`,
    );
  }

  linea(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: readonly [number, number, number],
    grosor = 0.6,
  ): void {
    this.ops.push(
      `${num(color[0])} ${num(color[1])} ${num(color[2])} RG ${num(grosor)} w ${num(x1)} ${num(A4.alto - y1)} m ${num(x2)} ${num(A4.alto - y2)} l S`,
    );
  }

  imagen(img: ImagenPdf, x: number, y: number, ancho: number, alto: number): void {
    this.imagenes.push(img);
    const n = this.imagenes.length;
    this.ops.push(
      `q ${num(ancho)} 0 0 ${num(alto)} ${num(x)} ${num(A4.alto - y - alto)} cm /Im${n} Do Q`,
    );
  }

  /** El archivo PDF. */
  bytes(): Uint8Array {
    const partes: (string | Uint8Array)[] = [];
    const desplazamientos: number[] = [];
    let longitud = 0;
    const codificar = (s: string) => {
      const b = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
      return b;
    };
    const poner = (p: string | Uint8Array) => {
      const b = typeof p === "string" ? codificar(p) : p;
      partes.push(b);
      longitud += b.length;
    };
    const objeto = (n: number, cuerpo: string | (string | Uint8Array)[]) => {
      desplazamientos[n] = longitud;
      poner(`${n} 0 obj\n`);
      for (const p of Array.isArray(cuerpo) ? cuerpo : [cuerpo]) poner(p);
      poner("\nendobj\n");
    };

    const nPag = this.paginas.length;
    const nImg = this.imagenes.length;
    // 1 catálogo, 2 páginas, 3 y 4 fuentes, luego imágenes, luego (página, contenido) por página.
    const primeraImagen = 5;
    const primeraPagina = primeraImagen + nImg;
    poner("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n");
    objeto(1, "<< /Type /Catalog /Pages 2 0 R >>");
    const kids = Array.from({ length: nPag }, (_, i) => `${primeraPagina + 2 * i} 0 R`).join(" ");
    objeto(2, `<< /Type /Pages /Kids [${kids}] /Count ${nPag} >>`);
    objeto(3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    objeto(
      4,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    );
    this.imagenes.forEach((img, i) => {
      objeto(primeraImagen + i, [
        `<< /Type /XObject /Subtype /Image /Width ${img.ancho} /Height ${img.alto} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.datos.length} >>\nstream\n`,
        img.datos,
        "\nendstream",
      ]);
    });
    const xobjetos = this.imagenes.map((_, i) => `/Im${i + 1} ${primeraImagen + i} 0 R`).join(" ");
    this.paginas.forEach((ops, i) => {
      const nPagina = primeraPagina + 2 * i;
      const contenido = ops.join("\n");
      objeto(
        nPagina,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(A4.ancho)} ${num(A4.alto)}] ` +
          `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${xobjetos} >> >> ` +
          `/Contents ${nPagina + 1} 0 R >>`,
      );
      objeto(
        nPagina + 1,
        `<< /Length ${codificar(contenido).length} >>\nstream\n${contenido}\nendstream`,
      );
    });
    const total = primeraPagina + 2 * nPag;
    const inicioXref = longitud;
    let xref = `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let n = 1; n < total; n++)
      xref += `${String(desplazamientos[n]).padStart(10, "0")} 00000 n \n`;
    poner(xref);
    poner(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`);
    const salida = new Uint8Array(longitud);
    let o = 0;
    for (const p of partes) {
      salida.set(p as Uint8Array, o);
      o += (p as Uint8Array).length;
    }
    return salida;
  }
}
