import type { SVGProps } from "react";

/** Iconos de trazo (24×24) dibujados a mano para no añadir dependencias. */
function Icono({ children, ...p }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={22}
      height={22}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...p}
    >
      {children}
    </svg>
  );
}

export const IconoDeshacer = () => (
  <Icono>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </Icono>
);
export const IconoRehacer = () => (
  <Icono>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
  </Icono>
);
export const IconoImagen = () => (
  <Icono>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-5-5L5 21" />
  </Icono>
);
export const IconoMas = () => (
  <Icono>
    <circle cx="5" cy="12" r="1" />
    <circle cx="12" cy="12" r="1" />
    <circle cx="19" cy="12" r="1" />
  </Icono>
);
export const IconoMover = () => (
  <Icono>
    <path d="m4 4 7 16 2.5-6.5L20 11z" />
  </Icono>
);
export const IconoJugadores = () => (
  <Icono>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5" />
    <path d="M16 4.8a3.2 3.2 0 0 1 0 6.3" />
    <path d="M18 14.8c1.6.7 2.7 2.4 3 5.2" />
  </Icono>
);
export const IconoMaterial = () => (
  <Icono>
    <path d="M10 3h4l4.5 15h-13z" />
    <path d="M3.5 21h17" />
    <path d="M8.2 11h7.6" />
  </Icono>
);
export const IconoDibujo = () => (
  <Icono>
    <path d="M4 20c4-1 6-4 8-8s4-7 8-8" />
    <path d="M15 4h5v5" />
  </Icono>
);
export const IconoDuplicar = () => (
  <Icono>
    <rect x="8" y="8" width="13" height="13" rx="2" />
    <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
  </Icono>
);
export const IconoBorrar = () => (
  <Icono>
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M19 6l-1 14H6L5 6" />
    <path d="M10 11v6M14 11v6" />
  </Icono>
);
export const IconoGirarIzq = () => (
  <Icono>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </Icono>
);
export const IconoGirarDer = () => (
  <Icono>
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
  </Icono>
);
export const IconoAgrandar = () => (
  <Icono>
    <circle cx="11" cy="11" r="7" />
    <path d="M11 8v6M8 11h6M21 21l-5-5" />
  </Icono>
);
export const IconoReducir = () => (
  <Icono>
    <circle cx="11" cy="11" r="7" />
    <path d="M8 11h6M21 21l-5-5" />
  </Icono>
);
export const IconoCerrar = () => (
  <Icono>
    <path d="M18 6 6 18M6 6l12 12" />
  </Icono>
);
export const IconoCentrar = () => (
  <Icono>
    <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />
  </Icono>
);
export const IconoCampo = () => (
  <Icono>
    <rect x="2.5" y="5" width="19" height="14" rx="1" />
    <path d="M12 5v14" />
    <circle cx="12" cy="12" r="2.5" />
  </Icono>
);
export const IconoTexto = () => (
  <Icono>
    <path d="M5 6V4h14v2M12 4v16M9 20h6" />
  </Icono>
);
export const IconoRecta = () => (
  <Icono>
    <path d="M4 20 20 4" />
  </Icono>
);
/** Cadena rota: soltar una flecha de los jugadores a los que está pegada. */
export const IconoSoltar = () => (
  <Icono>
    <path d="M9 15 7.5 16.5a3 3 0 0 1-4.2-4.2L6 9.6a3 3 0 0 1 4.2 0M15 9l1.5-1.5a3 3 0 0 1 4.2 4.2L18 14.4a3 3 0 0 1-4.2 0M4 4l3 3M20 20l-3-3" />
  </Icono>
);
export const IconoCheck = () => (
  <Icono>
    <path d="M20 6 9 17l-5-5" />
  </Icono>
);
export const IconoPlay = () => (
  <Icono>
    <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
  </Icono>
);
export const IconoCapasTacticas = () => (
  <Icono>
    <path d="M12 3 3 8l9 5 9-5z" />
    <path d="m3 13 9 5 9-5" />
  </Icono>
);
export const IconoCapaBloque = () => (
  <Icono>
    <path d="M5 8 11 4l8 5-2 10-10 1z" fill="currentColor" fillOpacity="0.2" />
    <circle cx="11" cy="4" r="1.6" fill="currentColor" />
    <circle cx="19" cy="9" r="1.6" fill="currentColor" />
    <circle cx="7" cy="20" r="1.6" fill="currentColor" />
  </Icono>
);
export const IconoCapaDefensor = () => (
  <Icono>
    <path d="M16 3v18" strokeDasharray="3 2.5" />
    <circle cx="16" cy="12" r="2.4" fill="currentColor" />
    <circle cx="7" cy="7" r="1.8" />
    <circle cx="8" cy="17" r="1.8" />
  </Icono>
);
export const IconoCapaCarriles = () => (
  <Icono>
    <rect x="3" y="3" width="18" height="18" rx="1.5" />
    <path d="M7 3v18M10.5 3v18M13.5 3v18M17 3v18" strokeDasharray="2.5 2" />
  </Icono>
);
export const IconoCapaEspacios = () => (
  <Icono>
    <rect x="3" y="3" width="18" height="18" rx="1.5" />
    <path d="M3 10l7 2 4-9M10 12l2 9M14 3l1 8 6 2M12 21l3-10" />
  </Icono>
);
export const IconoPresentar = () => (
  <Icono>
    <rect x="2.5" y="4" width="19" height="13" rx="1.5" />
    <path d="M10 7.8v5.4l4.5-2.7z" fill="currentColor" />
    <path d="M8 21h8M12 17v4" />
  </Icono>
);
export const IconoAnterior = () => (
  <Icono>
    <path d="M15 6l-6 6 6 6" />
  </Icono>
);
export const IconoSiguiente = () => (
  <Icono>
    <path d="M9 6l6 6-6 6" />
  </Icono>
);
export const IconoRepetir = () => (
  <Icono>
    <path d="M4 12a8 8 0 1 0 2.4-5.7" />
    <path d="M4 4v4.5h4.5" />
  </Icono>
);
export const IconoSeguido = () => (
  <Icono>
    <path d="M4 5.5v13l8-6.5zM12 5.5v13l8-6.5z" fill="currentColor" />
  </Icono>
);
export const IconoStop = () => (
  <Icono>
    <rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />
  </Icono>
);
export const IconoVolver = () => (
  <Icono>
    <path d="M15 18 9 12l6-6" />
  </Icono>
);
export const IconoVideo = () => (
  <Icono>
    <rect x="2.5" y="6" width="13" height="12" rx="2" />
    <path d="m15.5 10.5 6-3.5v10l-6-3.5" />
  </Icono>
);
export const IconoReloj = () => (
  <Icono>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2.5M9.5 2.5h5" />
  </Icono>
);
export const IconoPerfil = () => (
  <Icono>
    <circle cx="10" cy="12" r="6" />
    <path d="M16 12h6M19 9l3 3-3 3" />
  </Icono>
);
export const IconoCapas = () => (
  <Icono>
    <path d="m12 3 9 5-9 5-9-5z" />
    <path d="m3 13 9 5 9-5" />
  </Icono>
);
export const IconoAnadir = () => (
  <Icono>
    <path d="M12 5v14M5 12h14" />
  </Icono>
);
export const IconoPuntaFinal = () => (
  <Icono>
    <path d="M3 12h17M15 7l5 5-5 5" />
  </Icono>
);
export const IconoPuntaAmbas = () => (
  <Icono>
    <path d="M3.5 12h17M8.5 7l-5 5 5 5M15.5 7l5 5-5 5" />
  </Icono>
);
export const IconoSinPunta = () => (
  <Icono>
    <path d="M3 12h18" />
  </Icono>
);
export const IconoCurvar = () => (
  <Icono>
    <path d="M4 18C6 8 18 8 20 18" />
  </Icono>
);
export const IconoLapiz = () => (
  <Icono>
    <path d="M4 20l1-4L16 5l3 3L8 19z" />
    <path d="M14 7l3 3" />
  </Icono>
);
export const IconoFlechas = () => (
  <Icono>
    <path d="M4 20 18 6" />
    <path d="M11 6h7v7" />
  </Icono>
);
export const IconoFormaRect = () => (
  <Icono>
    <rect x="4" y="6" width="16" height="12" rx="1" />
  </Icono>
);
export const IconoFormaCirculo = () => (
  <Icono>
    <circle cx="12" cy="12" r="8" />
  </Icono>
);
export const IconoBordeDiscontinuo = () => (
  <Icono>
    <rect x="4" y="5" width="16" height="14" rx="1" strokeDasharray="3 2.5" />
  </Icono>
);
export const IconoBordeContinuo = () => (
  <Icono>
    <rect x="4" y="5" width="16" height="14" rx="1" />
  </Icono>
);
export const IconoRelleno = () => (
  <Icono>
    <rect x="4" y="5" width="16" height="14" rx="1" fill="currentColor" fillOpacity="0.35" />
  </Icono>
);
export const IconoGrosor = () => (
  <Icono>
    <path d="M4 7h16" strokeWidth={1.2} />
    <path d="M4 12h16" strokeWidth={2.4} />
    <path d="M4 17.5h16" strokeWidth={3.8} />
  </Icono>
);
export const IconoMedia = () => (
  <Icono>
    <path d="M14 4H4.5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h15a2 2 0 0 0 2-2v-5" />
    <path d="m9 9.5 4.5 2.5L9 14.5z" fill="currentColor" />
    <path d="M19 2.5v6M16 5.5h6" />
  </Icono>
);
export const IconoPausa = () => (
  <Icono>
    <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" />
    <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" />
  </Icono>
);
export const IconoAtras5 = () => (
  <Icono>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
    <text
      x="12"
      y="15.5"
      textAnchor="middle"
      fontSize="8"
      fill="currentColor"
      stroke="none"
      fontWeight="700"
    >
      5
    </text>
  </Icono>
);
export const IconoAdelante5 = () => (
  <Icono>
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
    <text
      x="12"
      y="15.5"
      textAnchor="middle"
      fontSize="8"
      fill="currentColor"
      stroke="none"
      fontWeight="700"
    >
      5
    </text>
  </Icono>
);
export const IconoFotogramaAtras = () => (
  <Icono>
    <path d="M6 5v14" />
    <path d="M18 5 9 12l9 7z" fill="currentColor" />
  </Icono>
);
export const IconoFotogramaAdelante = () => (
  <Icono>
    <path d="M18 5v14" />
    <path d="M6 5l9 7-9 7z" fill="currentColor" />
  </Icono>
);
export const IconoGoma = () => (
  <Icono>
    <path d="m7 21-4-4L14 6l6 6-9 9z" />
    <path d="M7 21h13" />
    <path d="m10 10 6 6" />
  </Icono>
);
export const IconoFlechaDiscontinua = () => (
  <Icono>
    <path d="M4 20 18 6" strokeDasharray="3 3" />
    <path d="M11 6h7v7" />
  </Icono>
);
export const IconoCaptura = () => (
  <Icono>
    <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
    <circle cx="12" cy="13" r="3.5" />
  </Icono>
);
export const IconoExportar = () => (
  <Icono>
    <path d="M12 3v12M7 10l5 5 5-5" />
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </Icono>
);
export const IconoAsistente = () => (
  <Icono>
    <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </Icono>
);
export const IconoMicrofono = () => (
  <Icono>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0" />
    <path d="M12 18v3" />
  </Icono>
);
export const IconoMenu = () => (
  <Icono>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </Icono>
);
export const IconoGrafica = () => (
  <Icono>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </Icono>
);
export const IconoClips = () => (
  <Icono>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="M3 9h18M7 5l2 4M12 5l2 4M17 5l2 4" />
  </Icono>
);
export const IconoSesion = () => (
  <Icono>
    <rect x="5" y="4" width="14" height="17" rx="2" />
    <path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h4" />
  </Icono>
);
export const IconoCamiseta = () => (
  <Icono>
    <path d="M8 3 4 5 2 10l4 1.5V21h12v-9.5L22 10l-2-5-4-2a4 4 0 0 1-8 0z" />
  </Icono>
);
export const IconoCalendario = () => (
  <Icono>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </Icono>
);
export const IconoLupa = () => (
  <Icono>
    <circle cx="11" cy="11" r="6" />
    <path d="m20 20-4.5-4.5" />
  </Icono>
);
export const IconoGuardar = () => (
  <Icono>
    <path d="M5 3h11l3 3v15H5z" />
    <path d="M8 3v6h8V3M8 21v-7h8v7" />
  </Icono>
);
export const IconoCarpeta = () => (
  <Icono>
    <path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
  </Icono>
);
export const IconoMarcaInicio = () => (
  <Icono>
    <path d="M8 4H5v16h3M12 8l4 4-4 4" />
  </Icono>
);
export const IconoMarcaFin = () => (
  <Icono>
    <path d="M16 4h3v16h-3M12 8l-4 4 4 4" />
  </Icono>
);
export const IconoDescargar = () => (
  <Icono>
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </Icono>
);
export const IconoAjustes = () => (
  <Icono>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Icono>
);
