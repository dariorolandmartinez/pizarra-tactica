"use client";

import { useEffect, useState } from "react";
import { fusionar, leerInstantanea } from "@/core/sincronizar/fusion";
import { descargar } from "@/export/guardar";
import {
  cerrarSesion,
  ID_CLIENTE_COMPILADO,
  iniciarSesion,
  sincronizar,
  type ResumenSincronizacion,
} from "@/sincronizar/google";
import { guardarAjuste, leerAjuste } from "@/storage/db";
import { aplicarInstantanea, instantaneaLocal } from "@/storage/sincronizacion";
import { useCambiosPartido } from "@/store/cambiosPartido";
import { Boton } from "../Boton";
import { InstalarApp } from "./InstalarApp";
import { haceCuanto } from "../fechas";
import { claseEntrada } from "../partidos/comun";
import { MemoriaIAArchivo } from "../partidos/ModuloPartidos";
import { relojMs } from "../reloj";

const ORIGEN_WEB = "https://dariorolandmartinez.github.io";

/** «Ajustes»: cuenta de Google para sincronizar dispositivos, copia en archivo y memoria de la IA. */
export function ModuloAjustes() {
  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-y-auto overscroll-contain"
      data-testid="modulo-ajustes"
    >
      <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-3 py-4 sm:px-5">
        <h1 className="hidden text-[26px] leading-tight font-bold tracking-tight md:block">
          Ajustes
        </h1>
        <InstalarApp />
        <CuentaGoogle />
        <CopiaEnArchivo />
        <section className="flex flex-col gap-2">
          <h2 className="text-[16px] font-semibold">Memoria de la IA</h2>
          <MemoriaIAArchivo />
        </section>
      </div>
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-white/8">
      <h2 className="text-[16px] font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

function CuentaGoogle() {
  const [idPegado, setIdPegado] = useState<string | null>(null);
  const [conectado, setConectado] = useState(false);
  const [ultima, setUltima] = useState<{ t: number; resumen: ResumenSincronizacion } | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [texto, setTexto] = useState("");
  const [cargado, setCargado] = useState(false);

  useEffect(() => {
    void Promise.all([
      leerAjuste<string | null>("google-id-cliente", null),
      leerAjuste<boolean>("google-conectado", false),
      leerAjuste<{ t: number; resumen: ResumenSincronizacion } | null>("google-ultima", null),
    ]).then(([id, c, u]) => {
      setIdPegado(id);
      setConectado(c);
      setUltima(u);
      setCargado(true);
    });
  }, []);

  const idCliente = ID_CLIENTE_COMPILADO || idPegado || "";

  const sincronizarAhora = async () => {
    setError(null);
    setOcupado(true);
    try {
      setEstado("Conectando con Google…");
      const t = await iniciarSesion(idCliente, relojMs);
      await guardarAjuste("google-conectado", true);
      setConectado(true);
      const resumen = await sincronizar(t, relojMs(), setEstado);
      const u = { t: relojMs(), resumen };
      await guardarAjuste("google-ultima", u);
      setUltima(u);
      setEstado(
        `Sincronizado: ${resumen.ejercicios} ejercicios, ${resumen.partidos} partidos y ${resumen.clips} clips` +
          (resumen.subidos || resumen.bajados
            ? ` (${resumen.subidos} clips subidos, ${resumen.bajados} bajados).`
            : "."),
      );
      useCambiosPartido.getState().avisar();
    } catch (e) {
      setEstado(null);
      setError(e instanceof Error ? e.message : "No se pudo sincronizar");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Seccion titulo="Cuenta de Google">
      <p className="text-[14px] text-white/70">
        Con tu cuenta de Google tienes lo mismo en el móvil, la tablet y el portátil: ejercicios,
        partidos, jugadas, análisis, clips y lo que ha aprendido la IA. Se guarda en una carpeta
        privada de tu Google Drive que solo usa esta app. Gratis, sin otra cuenta.
      </p>
      {!cargado ? null : !idCliente ? (
        <div className="flex flex-col gap-3" data-testid="google-sin-configurar">
          <p className="text-[14px] text-amber-200">
            Falta un paso de una sola vez: crear la «llave» de la app en Google (10 minutos, gratis,
            sin tarjeta). Pega aquí el ID de cliente que te da Google.
          </p>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const id = texto.trim();
              if (!/\.apps\.googleusercontent\.com$/.test(id)) {
                setError("Ese no parece un ID de cliente (acaba en .apps.googleusercontent.com).");
                return;
              }
              setError(null);
              void guardarAjuste("google-id-cliente", id).then(() => setIdPegado(id));
            }}
          >
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="xxxxxxxx.apps.googleusercontent.com"
              aria-label="ID de cliente de Google"
              className={`${claseEntrada} min-w-0 flex-1`}
            />
            <Boton type="submit" variante="principal">
              Guardar
            </Boton>
          </form>
          <details className="rounded-xl bg-white/5 p-3 text-[14px] text-white/75">
            <summary className="cursor-pointer font-semibold text-white/90">
              Cómo conseguir el ID de cliente
            </summary>
            <ol className="mt-2 flex list-decimal flex-col gap-1.5 pl-5">
              <li>
                Entra en <b>console.cloud.google.com</b> con tu cuenta de Google y crea un proyecto
                (por ejemplo «Pizarra»).
              </li>
              <li>
                En «APIs y servicios» → «Biblioteca», busca <b>Google Drive API</b> y pulsa
                «Habilitar».
              </li>
              <li>
                En «Pantalla de consentimiento de OAuth»: tipo <b>Externo</b>, nombre de la app y tu
                correo; en «Usuarios de prueba» añade tu propio correo.
              </li>
              <li>
                En «Credenciales» → «Crear credenciales» → <b>ID de cliente de OAuth</b> → tipo
                «Aplicación web». En «Orígenes autorizados de JavaScript» pon <b>{ORIGEN_WEB}</b>.
              </li>
              <li>
                Copia el ID de cliente que te da y pégalo arriba (o pásamelo y lo dejo puesto).
              </li>
            </ol>
            <p className="mt-2 text-[13px] text-white/55">
              Al entrar, Google avisará de que la app «no está verificada»: es normal, es tu propia
              app. Pulsa «Continuar».
            </p>
          </details>
        </div>
      ) : (
        <div className="flex flex-col gap-2" data-testid="google-configurado">
          <div className="flex flex-wrap items-center gap-2">
            <Boton variante="principal" disabled={ocupado} onClick={() => void sincronizarAhora()}>
              {conectado ? "Sincronizar ahora" : "Iniciar sesión con Google"}
            </Boton>
            {conectado && (
              <Boton
                variante="fantasma"
                disabled={ocupado}
                onClick={() => {
                  cerrarSesion();
                  setConectado(false);
                  void guardarAjuste("google-conectado", false);
                  setEstado("Sesión cerrada en este dispositivo. Tus datos siguen aquí.");
                }}
              >
                Cerrar sesión
              </Boton>
            )}
            {!ID_CLIENTE_COMPILADO && (
              <Boton
                variante="fantasma"
                disabled={ocupado}
                onClick={() => {
                  setIdPegado(null);
                  void guardarAjuste("google-id-cliente", null);
                }}
              >
                Cambiar ID
              </Boton>
            )}
          </div>
          <p className="text-[13px] text-white/55">
            {conectado
              ? ultima
                ? `Última vez: ${haceCuanto(ultima.t)}. Pulsa «Sincronizar ahora» al empezar y al terminar en cada dispositivo.`
                : "Conectado. Pulsa «Sincronizar ahora» para juntar lo de este dispositivo con tu cuenta."
              : "Entra con la misma cuenta de Google en cada dispositivo."}
          </p>
          {!conectado && (
            <p className="text-[13px] text-white/55">
              La primera vez Google avisará de que la app «no está verificada»: es normal, es tu
              propia app. Pulsa «Continuar» y da permiso para guardar en Drive.
            </p>
          )}
        </div>
      )}
      {estado && (
        <p role="status" className="text-[14px] text-emerald-300">
          {estado}
        </p>
      )}
      {error && <p className="text-[14px] text-red-300">{error}</p>}
    </Seccion>
  );
}

function CopiaEnArchivo() {
  const [estado, setEstado] = useState<string | null>(null);
  const guardar = async () => {
    const inst = await instantaneaLocal(relojMs());
    const blob = new Blob([JSON.stringify(inst)], { type: "application/json" });
    descargar(blob, `pizarra-copia-${new Date(inst.creada).toISOString().slice(0, 10)}.json`);
    setEstado("Copia guardada en un archivo (sin los vídeos de los clips).");
  };
  const cargar = async (f: File) => {
    const archivo = leerInstantanea(await f.text());
    if (!archivo) {
      setEstado("Ese archivo no es una copia de esta app.");
      return;
    }
    await aplicarInstantanea(fusionar(await instantaneaLocal(relojMs()), archivo));
    useCambiosPartido.getState().avisar();
    setEstado("Copia cargada: se ha juntado con lo que ya tenías.");
  };
  return (
    <Seccion titulo="Copia en archivo">
      <p className="text-[14px] text-white/70">
        Sin cuenta: guarda todo en un archivo y ábrelo en otro dispositivo (se junta con lo que
        haya). Los vídeos de los clips no van en el archivo.
      </p>
      <div className="flex flex-wrap gap-2" data-testid="copia-archivo">
        <Boton onClick={() => void guardar()}>Guardar copia en archivo</Boton>
        <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-3 font-semibold hover:bg-white/10">
          Cargar copia
          <input
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Cargar copia de seguridad"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void cargar(f);
            }}
          />
        </label>
      </div>
      {estado && (
        <p role="status" className="text-[14px] text-emerald-300">
          {estado}
        </p>
      )}
    </Seccion>
  );
}
