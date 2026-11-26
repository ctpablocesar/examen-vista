"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

const SHEET_PX = (148 * 96) / 25.4;

/**
 * Amplía la hoja A6 en pantalla para que ocupe el ancho disponible (sólo en pantalla;
 * en impresión la hoja mantiene sus medidas reales en mm).
 */
export function SheetViewport({
  children,
  min = 1,
  max = 2.1,
  className = "",
}: {
  children: ReactNode;
  min?: number;
  max?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const width = el.clientWidth;
      const next = Math.min(max, Math.max(min, (width - 2) / SHEET_PX));
      setZoom(Math.round(next * 1000) / 1000);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [min, max]);

  return (
    <div
      ref={ref}
      className={`rs-zoomable overflow-x-auto overflow-y-visible print:overflow-visible ${className}`}
      style={{ ["--rs-zoom" as string]: zoom ?? 1, visibility: zoom == null ? "hidden" : undefined }}
    >
      {/* w-max evita que el contenido centrado se desborde hacia la izquierda (no desplazable) en pantallas angostas. */}
      <div className="w-max min-w-full print:w-auto">{children}</div>
    </div>
  );
}
