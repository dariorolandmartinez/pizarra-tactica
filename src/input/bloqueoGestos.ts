/**
 * Evita que la página haga scroll, zoom, selección de texto o abra el menú contextual.
 * Complementa al CSS (touch-action: none, overscroll-behavior: none, user-select: none).
 * Devuelve una función que retira los escuchadores.
 */
export function instalarBloqueoGestos(doc: Document = document): () => void {
  const prevenir = (e: Event) => e.preventDefault();
  // Pellizco con varios dedos fuera del lienzo (los paneles con scroll siguen funcionando con un dedo).
  const tactil = (e: TouchEvent) => {
    if (e.touches.length > 1) e.preventDefault();
  };
  // Pellizco del trackpad en el portátil llega como rueda con Ctrl.
  const rueda = (e: WheelEvent) => {
    if (e.ctrlKey) e.preventDefault();
  };

  const opcionesActivas: AddEventListenerOptions = { passive: false };
  doc.addEventListener("contextmenu", prevenir);
  doc.addEventListener("selectstart", prevenir);
  doc.addEventListener("dragstart", prevenir);
  // Safari (iPad): gestos propietarios de zoom.
  doc.addEventListener("gesturestart", prevenir, opcionesActivas);
  doc.addEventListener("gesturechange", prevenir, opcionesActivas);
  doc.addEventListener("gestureend", prevenir, opcionesActivas);
  doc.addEventListener("touchmove", tactil, opcionesActivas);
  doc.addEventListener("wheel", rueda, opcionesActivas);

  return () => {
    doc.removeEventListener("contextmenu", prevenir);
    doc.removeEventListener("selectstart", prevenir);
    doc.removeEventListener("dragstart", prevenir);
    doc.removeEventListener("gesturestart", prevenir);
    doc.removeEventListener("gesturechange", prevenir);
    doc.removeEventListener("gestureend", prevenir);
    doc.removeEventListener("touchmove", tactil);
    doc.removeEventListener("wheel", rueda);
  };
}
