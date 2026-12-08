/**
 * Dictado por voz con el reconocimiento del propio navegador (Chrome/Edge, Safari). Es gratis y
 * no necesita cuenta; en Chrome el audio lo transcribe Google y hace falta conexión. Si el
 * navegador no lo tiene, queda el micrófono del teclado del móvil, que escribe en cualquier campo.
 */

interface ResultadoVoz {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}
interface EventoVoz {
  readonly resultIndex: number;
  readonly results: ArrayLike<ResultadoVoz>;
}
interface Reconocedor {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: EventoVoz) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
}
type ConstructorReconocedor = new () => Reconocedor;

function constructor(): ConstructorReconocedor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    SpeechRecognition?: ConstructorReconocedor;
    webkitSpeechRecognition?: ConstructorReconocedor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function vozDisponible(): boolean {
  return !!constructor();
}

/**
 * Escucha una frase. `alTexto` recibe lo reconocido hasta el momento (también lo provisional);
 * `alTerminar` se llama al acabar, con el motivo si ha fallado. Devuelve una función para parar.
 */
export function escuchar(
  alTexto: (texto: string) => void,
  alTerminar: (error?: string) => void,
): () => void {
  const C = constructor();
  if (!C) {
    alTerminar("no-disponible");
    return () => {};
  }
  const r = new C();
  r.lang = "es-ES";
  r.interimResults = true;
  r.continuous = false;
  let fallo: string | undefined;
  r.onresult = (e) => {
    let texto = "";
    for (let i = 0; i < e.results.length; i++) texto += e.results[i]![0].transcript;
    alTexto(texto.trim());
  };
  r.onerror = (e) => {
    fallo = e.error;
  };
  r.onend = () => alTerminar(fallo);
  try {
    r.start();
  } catch {
    alTerminar("no-disponible");
  }
  return () => r.stop();
}
