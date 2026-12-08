/** Hora actual en ms. Para manejadores de eventos y temporizadores (no para pintar). */
export function relojMs(): number {
  return Date.now();
}
