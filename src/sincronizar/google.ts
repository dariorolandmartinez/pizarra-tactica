import { fusionar, instantaneaVacia, leerInstantanea } from "@/core/sincronizar/fusion";
import {
  aplicarInstantanea,
  guardarVideoDeClipSincronizado,
  instantaneaLocal,
  videoYMiniaturaDeClip,
  videosDeClipsLocales,
} from "@/storage/sincronizacion";

/**
 * Cuenta de Google para tener lo mismo en el móvil, la tablet y el portátil: los datos se guardan
 * en la carpeta privada de la app en el Google Drive de Darío (appDataFolder: no se ve en su
 * Drive y la app solo puede tocar lo suyo). Sin servidor propio: el navegador habla con Google.
 * Necesita un ID de cliente OAuth (gratis) creado por Darío en Google Cloud.
 */
const AMBITO = "https://www.googleapis.com/auth/drive.appdata";
const ARCHIVO_DATOS = "pizarra-datos.json";

interface RespuestaToken {
  readonly access_token?: string;
  readonly expires_in?: number;
  readonly error?: string;
}
interface ClienteToken {
  requestAccessToken: (opciones?: { prompt?: string }) => void;
}
interface GoogleGis {
  accounts: {
    oauth2: {
      initTokenClient: (cfg: {
        client_id: string;
        scope: string;
        callback: (r: RespuestaToken) => void;
        error_callback?: (e: { type?: string; message?: string }) => void;
      }) => ClienteToken;
      revoke: (token: string, hecho?: () => void) => void;
    };
  };
}
declare global {
  interface Window {
    google?: GoogleGis;
  }
}

/**
 * ID de cliente OAuth de la app (proyecto «Pizarra Tactica» de Darío en Google Cloud, origen
 * https://dariorolandmartinez.github.io). Es público: no es una contraseña. Se puede cambiar al
 * compilar con NEXT_PUBLIC_GOOGLE_CLIENT_ID (vacío = pedirlo en Ajustes).
 */
const ID_CLIENTE_APP = "314767472796-ts296c3i3ub6sh7osisvbtu6kqjtpf2v.apps.googleusercontent.com";
export const ID_CLIENTE_COMPILADO = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ID_CLIENTE_APP;

let cargando: Promise<void> | null = null;
function cargarGoogle(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  cargando ??= new Promise<void>((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => res();
    s.onerror = () => {
      cargando = null;
      rej(new Error("No se pudo conectar con Google (¿sin internet?)"));
    };
    document.head.appendChild(s);
  });
  return cargando;
}

let token: { valor: string; caduca: number } | null = null;

/** Pide permiso a Google (la primera vez abre su ventana; luego suele ser inmediato). */
export async function iniciarSesion(idCliente: string, ahora: () => number): Promise<string> {
  if (token && token.caduca > ahora() + 60_000) return token.valor;
  await cargarGoogle();
  const gis = window.google!;
  return new Promise<string>((res, rej) => {
    const cliente = gis.accounts.oauth2.initTokenClient({
      client_id: idCliente,
      scope: AMBITO,
      callback: (r) => {
        if (r.error || !r.access_token) {
          rej(
            new Error(
              r.error === "access_denied" ? "Permiso denegado" : "No se pudo iniciar sesión",
            ),
          );
          return;
        }
        token = { valor: r.access_token, caduca: ahora() + (r.expires_in ?? 3600) * 1000 };
        res(r.access_token);
      },
      error_callback: (e) =>
        rej(
          new Error(
            e.type === "popup_closed"
              ? "Se cerró la ventana de Google"
              : "No se pudo iniciar sesión",
          ),
        ),
    });
    cliente.requestAccessToken({ prompt: "" });
  });
}

export function cerrarSesion(): void {
  if (token && window.google) window.google.accounts.oauth2.revoke(token.valor);
  token = null;
}

// ---- Google Drive (carpeta privada de la app) ----

interface ArchivoDrive {
  readonly id: string;
  readonly name: string;
}

async function drive(tokenAcceso: string, url: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(url, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${tokenAcceso}` },
  });
  if (r.status === 401) {
    token = null;
    throw new Error("La sesión de Google ha caducado: vuelve a pulsar «Sincronizar»");
  }
  if (!r.ok) throw new Error(`Google Drive respondió ${r.status}`);
  return r;
}

async function listar(t: string): Promise<ArchivoDrive[]> {
  const todos: ArchivoDrive[] = [];
  let pagina = "";
  do {
    const r = await drive(
      t,
      `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name)${pagina ? `&pageToken=${pagina}` : ""}`,
    );
    const d = (await r.json()) as { files?: ArchivoDrive[]; nextPageToken?: string };
    todos.push(...(d.files ?? []));
    pagina = d.nextPageToken ?? "";
  } while (pagina);
  return todos;
}

async function bajar(t: string, id: string): Promise<Blob> {
  return (await drive(t, `https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).blob();
}

async function subir(t: string, nombre: string, datos: Blob, existente?: string): Promise<void> {
  if (existente) {
    await drive(
      t,
      `https://www.googleapis.com/upload/drive/v3/files/${existente}?uploadType=media`,
      {
        method: "PATCH",
        body: datos,
      },
    );
    return;
  }
  const forma = new FormData();
  forma.append(
    "metadata",
    new Blob([JSON.stringify({ name: nombre, parents: ["appDataFolder"] })], {
      type: "application/json",
    }),
  );
  forma.append("file", datos);
  await drive(t, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart", {
    method: "POST",
    body: forma,
  });
}

async function borrar(t: string, id: string): Promise<void> {
  await drive(t, `https://www.googleapis.com/drive/v3/files/${id}`, { method: "DELETE" });
}

export interface ResumenSincronizacion {
  readonly ejercicios: number;
  readonly partidos: number;
  readonly clips: number;
  readonly subidos: number;
  readonly bajados: number;
}

/**
 * Junta lo de este dispositivo con lo de la cuenta (gana lo más reciente de cada cosa; lo borrado
 * no vuelve), lo guarda en los dos sitios y sube o baja los vídeos de los clips que falten.
 */
export async function sincronizar(
  t: string,
  ahora: number,
  alProgreso?: (texto: string) => void,
): Promise<ResumenSincronizacion> {
  alProgreso?.("Leyendo tu cuenta…");
  const archivos = await listar(t);
  const datos = archivos.find((a) => a.name === ARCHIVO_DATOS);
  const nube = datos
    ? (leerInstantanea(await (await bajar(t, datos.id)).text()) ?? instantaneaVacia())
    : instantaneaVacia();
  alProgreso?.("Juntando con este dispositivo…");
  const junto = fusionar(await instantaneaLocal(ahora), nube);
  await aplicarInstantanea(junto);
  alProgreso?.("Guardando en tu cuenta…");
  await subir(
    t,
    ARCHIVO_DATOS,
    new Blob([JSON.stringify(junto)], { type: "application/json" }),
    datos?.id,
  );

  // Vídeos de los clips: cada uno, un archivo «clip-<id>.mp4» (y su miniatura).
  const enNube = new Map(archivos.map((a) => [a.name, a.id]));
  const clips = (junto.tablas.clips ?? []).map((c) => c.id);
  const locales = await videosDeClipsLocales();
  let subidos = 0;
  let bajados = 0;
  for (const [i, id] of clips.entries()) {
    const nombre = `clip-${id}.mp4`;
    const mini = `clipmini-${id}.jpg`;
    if (locales.has(id) && !enNube.has(nombre)) {
      alProgreso?.(`Subiendo clips… ${i + 1} de ${clips.length}`);
      const v = await videoYMiniaturaDeClip(id);
      if (v) {
        await subir(t, nombre, v.video);
        if (v.miniatura) await subir(t, mini, v.miniatura);
        subidos++;
      }
    } else if (!locales.has(id) && enNube.has(nombre)) {
      alProgreso?.(`Bajando clips… ${i + 1} de ${clips.length}`);
      const video = await bajar(t, enNube.get(nombre)!);
      const miniatura = enNube.has(mini) ? await bajar(t, enNube.get(mini)!) : null;
      await guardarVideoDeClipSincronizado(id, video, miniatura);
      bajados++;
    }
  }
  // Los vídeos de clips borrados se quitan también de la cuenta.
  for (const b of junto.borrados.filter((x) => x.tabla === "clips")) {
    for (const nombre of [`clip-${b.id}.mp4`, `clipmini-${b.id}.jpg`]) {
      const id = enNube.get(nombre);
      if (id) await borrar(t, id).catch(() => undefined);
    }
  }
  return {
    ejercicios: (junto.tablas.pizarras ?? []).length,
    partidos: (junto.tablas.partidos ?? []).length,
    clips: clips.length,
    subidos,
    bajados,
  };
}
