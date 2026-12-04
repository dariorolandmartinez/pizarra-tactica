/**
 * Mide los fotogramas por segundo a partir de marcas de tiempo (ms) de requestAnimationFrame.
 * No depende del DOM: el componente le pasa los tiempos y así se puede probar.
 */
export interface ResumenFps {
  /** FPS medios de toda la sesión de medida. */
  readonly media: number;
  /** Peor FPS en una ventana de 1 s. */
  readonly peorSegundo: number;
  /** Fotogramas que tardaron más de 1,5 veces lo esperado a 60 Hz (> 25 ms). */
  readonly fotogramasLentos: number;
  readonly fotogramas: number;
  readonly duracionMs: number;
}

const UMBRAL_LENTO_MS = 25;
const VENTANA_MS = 1000;

export class MedidorFps {
  private inicio: number | null = null;
  private ultimo: number | null = null;
  private fotogramas = 0;
  private lentos = 0;
  private inicioVentana = 0;
  private fotogramasVentana = 0;
  private peor = Infinity;
  private actual = 0;

  /** Registra un fotograma en el instante `ahoraMs`. */
  fotograma(ahoraMs: number): void {
    if (this.inicio === null || this.ultimo === null) {
      this.inicio = ahoraMs;
      this.ultimo = ahoraMs;
      this.inicioVentana = ahoraMs;
      return;
    }
    const delta = ahoraMs - this.ultimo;
    this.ultimo = ahoraMs;
    this.fotogramas += 1;
    this.fotogramasVentana += 1;
    if (delta > UMBRAL_LENTO_MS) this.lentos += 1;
    const transcurrido = ahoraMs - this.inicioVentana;
    if (transcurrido >= VENTANA_MS) {
      this.actual = (this.fotogramasVentana * 1000) / transcurrido;
      this.peor = Math.min(this.peor, this.actual);
      this.inicioVentana = ahoraMs;
      this.fotogramasVentana = 0;
    }
  }

  /** FPS de la última ventana completa de 1 s (0 si aún no hay ninguna). */
  get fpsActual(): number {
    return this.actual;
  }

  resumen(): ResumenFps | null {
    if (this.inicio === null || this.ultimo === null || this.fotogramas === 0) return null;
    const duracionMs = this.ultimo - this.inicio;
    const media = duracionMs > 0 ? (this.fotogramas * 1000) / duracionMs : 0;
    return {
      media,
      peorSegundo: Number.isFinite(this.peor) ? this.peor : media,
      fotogramasLentos: this.lentos,
      fotogramas: this.fotogramas,
      duracionMs,
    };
  }
}
