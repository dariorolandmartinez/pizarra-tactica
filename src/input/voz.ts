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

/** Errores tras los que no tiene sentido seguir escuchando. */
const FATALES = new Set([
  "not-allowed",
  "service-not-allowed",
  "audio-capture",
  "network",
  "language-not-supported",
]);

const unir = (a: string, b: string) => [a, b].filter(Boolean).join(" ");

/**
 * Escucha hasta que se llame a la función que devuelve (Darío pulsa otra vez el micrófono):
 * aunque se quede callado no se corta. El navegador termina cada sesión tras un silencio, así que
 * se vuelve a arrancar sola y se va sumando el texto. `alTexto` recibe todo lo dicho hasta el
 * momento (también lo provisional); `alTerminar`, el motivo si ha fallado.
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
  // En Android el modo continuo repite frases: allí cada sesión es una frase y se reinicia.
  const continuo = !/android/i.test(navigator.userAgent);
  let parado = false;
  let fallo: string | undefined;
  let previo = "";
  let actual = "";
  let reinicios: number[] = [];
  let r: Reconocedor | null = null;

  const arrancar = () => {
    const rec = new C();
    rec.lang = "es-ES";
    rec.interimResults = true;
    rec.continuous = continuo;
    rec.onresult = (e) => {
      let texto = "";
      for (let i = 0; i < e.results.length; i++) texto += e.results[i]![0].transcript;
      actual = texto.trim();
      alTexto(unir(previo, actual));
    };
    rec.onerror = (e) => {
      if (FATALES.has(e.error)) fallo = e.error;
    };
    rec.onend = () => {
      previo = unir(previo, actual);
      actual = "";
      const ahora = Date.now();
      reinicios = reinicios.filter((t) => ahora - t < 3000);
      // Si se reinicia muchas veces seguidas sin escuchar nada, algo va mal: se para.
      if (!parado && !fallo && reinicios.length < 5) {
        reinicios.push(ahora);
        try {
          arrancar();
          return;
        } catch {
          fallo = "no-disponible";
        }
      }
      alTerminar(fallo);
    };
    r = rec;
    rec.start();
  };

  try {
    arrancar();
  } catch {
    alTerminar("no-disponible");
    return () => {};
  }
  return () => {
    parado = true;
    r?.stop();
  };
}
