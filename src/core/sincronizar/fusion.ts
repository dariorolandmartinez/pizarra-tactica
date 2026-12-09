/**
 * Sincronizar entre dispositivos (móvil, tablet, portátil) con una «instantánea» de los datos:
 * cada registro lleva cuándo se cambió por última vez y los borrados dejan una marca. Al juntar
 * dos instantáneas gana lo más reciente de cada registro y lo borrado no vuelve a aparecer.
 */
export interface Registro {
  readonly id: string;
  readonly actualizado?: number;
  readonly [campo: string]: unknown;
}

export interface Borrado {
  readonly tabla: string;
  readonly id: string;
  readonly t: number;
}

export interface Instantanea {
  readonly tipo: "pizarra-tactica-datos";
  readonly version: 1;
  readonly creada: number;
  readonly tablas: Readonly<Record<string, readonly Registro[]>>;
  readonly borrados: readonly Borrado[];
}

/** Cuándo se cambió un registro (los antiguos sin fecha cuentan como muy viejos). */
export function sello(r: Registro): number {
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
  return Math.max(n(r.actualizado), n(r.modificada), n(r.creado), n(r.creada));
}

export function instantaneaVacia(ahora = 0): Instantanea {
  return { tipo: "pizarra-tactica-datos", version: 1, creada: ahora, tablas: {}, borrados: [] };
}

/** Junta dos instantáneas: por cada registro, el más reciente; los borrados mandan si son posteriores. */
export function fusionar(a: Instantanea, b: Instantanea): Instantanea {
  const borrados = new Map<string, Borrado>();
  for (const x of [...a.borrados, ...b.borrados]) {
    const k = `${x.tabla}|${x.id}`;
    const previo = borrados.get(k);
    if (!previo || x.t > previo.t) borrados.set(k, x);
  }
  const tablas: Record<string, Registro[]> = {};
  const nombres = new Set([...Object.keys(a.tablas), ...Object.keys(b.tablas)]);
  for (const tabla of nombres) {
    const porId = new Map<string, Registro>();
    for (const r of [...(a.tablas[tabla] ?? []), ...(b.tablas[tabla] ?? [])]) {
      const previo = porId.get(r.id);
      if (!previo || sello(r) > sello(previo)) porId.set(r.id, r);
    }
    tablas[tabla] = [...porId.values()].filter((r) => {
      const borrado = borrados.get(`${tabla}|${r.id}`);
      return !borrado || borrado.t < sello(r);
    });
  }
  // Lo de un partido borrado se va con él.
  const partidos = new Set((tablas.partidos ?? []).map((p) => p.id));
  const sinPartido = (r: Registro) =>
    typeof r.partidoId === "string" &&
    borrados.has(`partidos|${r.partidoId}`) &&
    !partidos.has(r.partidoId);
  for (const tabla of ["eventos", "analisis"]) {
    if (tablas[tabla]) tablas[tabla] = tablas[tabla].filter((r) => !sinPartido(r));
  }
  return {
    tipo: "pizarra-tactica-datos",
    version: 1,
    creada: Math.max(a.creada, b.creada),
    tablas,
    borrados: [...borrados.values()],
  };
}

/** Lee una instantánea de un archivo o de la nube; null si no lo es. */
export function leerInstantanea(texto: string): Instantanea | null {
  try {
    const d = JSON.parse(texto) as Partial<Instantanea>;
    if (d.tipo !== "pizarra-tactica-datos" || d.version !== 1 || typeof d.tablas !== "object") {
      return null;
    }
    const tablas: Record<string, Registro[]> = {};
    for (const [nombre, lista] of Object.entries(d.tablas ?? {})) {
      if (Array.isArray(lista)) {
        tablas[nombre] = lista.filter(
          (r): r is Registro =>
            !!r && typeof r === "object" && typeof (r as Registro).id === "string",
        );
      }
    }
    const borrados = Array.isArray(d.borrados)
      ? d.borrados.filter(
          (x): x is Borrado =>
            !!x &&
            typeof x.tabla === "string" &&
            typeof x.id === "string" &&
            typeof x.t === "number",
        )
      : [];
    return {
      tipo: "pizarra-tactica-datos",
      version: 1,
      creada: typeof d.creada === "number" ? d.creada : 0,
      tablas,
      borrados,
    };
  } catch {
    return null;
  }
}
