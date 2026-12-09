/**
 * Hacia dónde gira la cámara (la XbotGo sigue el balón): entre dos fotogramas seguidos se busca
 * cuánto se ha desplazado el fondo en horizontal comparando el «perfil de columnas» (cuántos
 * bordes verticales hay en cada columna). Sumando esos desplazamientos sale el giro a lo largo de
 * la parte. Con la cámara en el centro del campo, girar a un lado = jugar en esa mitad.
 */

/** Perfil de columnas de una imagen en grises (ancho × alto, un byte por píxel), normalizado. */
export function perfilColumnas(gris: ArrayLike<number>, ancho: number, alto: number): Float64Array {
  const p = new Float64Array(ancho);
  for (let y = 0; y < alto; y++) {
    const fila = y * ancho;
    for (let x = 1; x < ancho - 1; x++) {
      p[x]! += Math.abs((gris[fila + x + 1] ?? 0) - (gris[fila + x - 1] ?? 0));
    }
  }
  let media = 0;
  for (const v of p) media += v / ancho;
  let varianza = 0;
  for (const v of p) varianza += (v - media) ** 2 / ancho;
  const sd = Math.sqrt(varianza) || 1;
  for (let x = 0; x < ancho; x++) p[x] = (p[x]! - media) / sd;
  return p;
}

/**
 * Desplazamiento (en píxeles) que mejor alinea el perfil `b` con el `a`: el contenido de `b` está
 * `dx` píxeles a la derecha de donde estaba en `a` (la cámara giró hacia la izquierda si dx > 0).
 * `calidad` es la correlación (0–1): por debajo de ~0,3 no es fiable (corte, movimiento brusco).
 */
export function desplazamiento(
  a: Float64Array,
  b: Float64Array,
  maximo: number,
): { dx: number; calidad: number } {
  const n = Math.min(a.length, b.length);
  let mejor = { dx: 0, calidad: -Infinity };
  for (let dx = -maximo; dx <= maximo; dx++) {
    let suma = 0;
    let cuenta = 0;
    for (let x = Math.max(0, -dx); x < Math.min(n, n - dx); x++) {
      suma += a[x]! * b[x + dx]!;
      cuenta++;
    }
    if (cuenta < n * 0.5) continue;
    const c = suma / cuenta;
    if (c > mejor.calidad) mejor = { dx, calidad: c };
  }
  return { dx: mejor.dx, calidad: Math.max(0, mejor.calidad) };
}

/** Giro acumulado (en anchos de imagen; positivo = hacia la derecha) a partir de los perfiles. */
export function giroAcumulado(perfiles: readonly Float64Array[], maximo: number): number[] {
  const giro: number[] = [];
  let acumulado = 0;
  perfiles.forEach((p, i) => {
    if (i > 0) {
      const { dx, calidad } = desplazamiento(perfiles[i - 1]!, p, maximo);
      if (calidad >= 0.3) acumulado -= dx / p.length;
    }
    giro.push(acumulado);
  });
  return giro;
}

/** El centro del recorrido de la cámara en la parte (entre los percentiles 5 y 95). */
export function centroDelGiro(giros: readonly number[]): number | null {
  if (giros.length < 10) return null;
  const orden = [...giros].sort((a, b) => a - b);
  const p = (q: number) => orden[Math.min(orden.length - 1, Math.floor(q * orden.length))]!;
  const izquierda = p(0.05);
  const derecha = p(0.95);
  if (derecha - izquierda < 0.3) return null; // apenas gira: no se puede saber
  return (izquierda + derecha) / 2;
}

/**
 * Campo en que pasa la jugada con la cámara en el centro: si atacamos hacia la derecha (vista
 * desde la cámara) y la cámara mira a la derecha del centro de su recorrido, es campo rival.
 */
export function campoPorGiro(
  giro: number,
  centro: number,
  ataque: "derecha" | "izquierda",
): "propio" | "rival" {
  const aLaDerecha = giro > centro;
  return aLaDerecha === (ataque === "derecha") ? "rival" : "propio";
}
