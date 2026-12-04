"use client";

import { useCallback, useState } from "react";

/** Tamaño en píxeles CSS de un elemento, actualizado con ResizeObserver. */
export function useTamano<T extends HTMLElement>(): [
  (el: T | null) => void,
  { ancho: number; alto: number },
] {
  const [tam, setTam] = useState({ ancho: 0, alto: 0 });
  const ref = useCallback((el: T | null) => {
    if (!el) return;
    const medir = () => {
      const r = el.getBoundingClientRect();
      setTam((prev) =>
        prev.ancho === Math.round(r.width) && prev.alto === Math.round(r.height)
          ? prev
          : { ancho: Math.round(r.width), alto: Math.round(r.height) },
      );
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, tam];
}
