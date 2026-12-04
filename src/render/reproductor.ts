/**
 * Bucle de reproducción con requestAnimationFrame. No toca React: `aplicar(t)` mueve
 * directamente los nodos de Konva. Devuelve una función que detiene y da el último `t`.
 */
export function reproducir(opciones: {
  duracion: number;
  aplicar: (t: number) => void;
  alTerminar: () => void;
}): () => number {
  let t = 0;
  let id = 0;
  let inicio: number | null = null;
  const paso = (ahora: number) => {
    inicio ??= ahora;
    t = Math.min((ahora - inicio) / 1000, opciones.duracion);
    opciones.aplicar(t);
    if (t >= opciones.duracion) {
      opciones.alTerminar();
      return;
    }
    id = requestAnimationFrame(paso);
  };
  opciones.aplicar(0);
  id = requestAnimationFrame(paso);
  return () => {
    cancelAnimationFrame(id);
    return t;
  };
}
