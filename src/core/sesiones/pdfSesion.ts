import { A4, anchoTexto, DocumentoPdf, envolver, type ImagenPdf } from "../pdf/pdf";
import { minutosTotales, textoMinutos, type Sesion } from "./sesion";

/** Lo que el PDF necesita de cada ejercicio (el dibujo ya convertido en JPEG). */
export interface EjercicioParaPdf {
  readonly nombre: string;
  readonly descripcion: string;
  readonly imagen: ImagenPdf | null;
  readonly minutos: number;
  readonly material: string;
  readonly reglas: string;
  readonly consignas: string;
}

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** «martes, 23 de diciembre de 2026» */
export function fechaLarga(ms: number): string {
  const d = new Date(ms);
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

const NEGRO = [0.1, 0.1, 0.12] as const;
const GRIS = [0.42, 0.42, 0.46] as const;
const ACENTO = [0.69, 0.2, 0.23] as const;
const SUAVE = [0.95, 0.95, 0.96] as const;
const M = 40;
const ANCHO = A4.ancho - 2 * M;
const ABAJO = A4.alto - 50;
/** Alto máximo del dibujo: caben dos ejercicios por página. */
const ALTO_DIBUJO = 205;

/** PDF limpio de la sesión para imprimir o mandar por WhatsApp. */
export function pdfDeSesion(
  s: Sesion,
  ejercicios: readonly EjercicioParaPdf[],
  materialNecesario: string,
): Uint8Array {
  const pdf = new DocumentoPdf();
  let y = M;

  const parrafo = (etiqueta: string, texto: string, tam = 10) => {
    if (!texto.trim()) return;
    const lineas = envolver(`${etiqueta} ${texto}`, ANCHO, tam);
    for (const [i, l] of lineas.entries()) {
      if (y + tam + 4 > ABAJO) {
        pdf.nuevaPagina();
        y = M;
      }
      if (i === 0 && l.startsWith(etiqueta)) {
        pdf.texto(M, y, etiqueta, { tam, negrita: true, color: NEGRO });
        const resto = l.slice(etiqueta.length);
        // El resto de la primera línea va detrás de la etiqueta en negrita.
        pdf.texto(M + anchoEtiqueta(etiqueta, tam), y, resto, { tam, color: NEGRO });
      } else {
        pdf.texto(M, y, l, { tam, color: NEGRO });
      }
      y += tam + 4;
    }
  };

  // Cabecera.
  pdf.rect(0, 0, A4.ancho, 6, ACENTO);
  pdf.texto(M, y, s.titulo, { tam: 20, negrita: true, color: NEGRO });
  y += 28;
  const datos = [
    fechaLarga(s.fecha),
    s.equipo.trim(),
    s.jugadores ? `${s.jugadores} jugadores` : "",
    `${ejercicios.length} ${ejercicios.length === 1 ? "ejercicio" : "ejercicios"} · ${textoMinutos(minutosTotales(s))}`,
  ].filter(Boolean);
  for (const l of envolver(datos.join("  ·  "), ANCHO, 10)) {
    pdf.texto(M, y, l, { tam: 10, color: GRIS });
    y += 14;
  }
  y += 6;
  parrafo("Objetivo:", s.objetivo);
  parrafo("Material:", materialNecesario || "—");
  parrafo("Notas:", s.notas);
  y += 6;
  pdf.linea(M, y, M + ANCHO, y, GRIS, 0.5);
  y += 14;

  ejercicios.forEach((e, i) => {
    const titulo = `${i + 1}. ${e.nombre}`;
    let alto = 0;
    let ancho = ANCHO;
    if (e.imagen) {
      alto = (ANCHO * e.imagen.alto) / e.imagen.ancho;
      if (alto > ALTO_DIBUJO) {
        alto = ALTO_DIBUJO;
        ancho = (ALTO_DIBUJO * e.imagen.ancho) / e.imagen.alto;
      }
    }
    // Que el título y el dibujo no se separen: si no caben, a la página siguiente.
    if (y + 22 + alto + 40 > ABAJO && y > M + 10) {
      pdf.nuevaPagina();
      y = M;
    }
    pdf.rect(M, y, ANCHO, 22, SUAVE);
    pdf.texto(M + 8, y + 5, titulo, { tam: 12, negrita: true, color: NEGRO });
    const min = `${e.minutos} min`;
    pdf.texto(M + ANCHO - 8 - anchoEtiqueta(min, 12), y + 5, min, {
      tam: 12,
      negrita: true,
      color: ACENTO,
    });
    y += 30;
    if (e.imagen) {
      pdf.imagen(e.imagen, M + (ANCHO - ancho) / 2, y, ancho, alto);
      y += alto + 10;
    }
    parrafo("Descripción:", e.descripcion);
    parrafo("Material:", e.material);
    parrafo("Reglas:", e.reglas);
    parrafo("Consignas:", e.consignas);
    y += 14;
  });

  // Pie de página en todas.
  const n = pdf.numeroPaginas;
  for (let p = 0; p < n; p++) {
    pdf.texto(M, A4.alto - 32, `${s.titulo} · Suite táctica`, { tam: 8, color: GRIS }, p);
    const pag = `Página ${p + 1} de ${n}`;
    pdf.texto(
      M + ANCHO - anchoEtiqueta(pag, 8, false),
      A4.alto - 32,
      pag,
      { tam: 8, color: GRIS },
      p,
    );
  }
  return pdf.bytes();
}

function anchoEtiqueta(t: string, tam: number, negrita = true): number {
  return anchoTexto(t, tam, negrita);
}
