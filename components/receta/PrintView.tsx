"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useBrand } from "@/components/Providers";
import { ArrowLeftIcon, PrinterIcon } from "@/components/ui/icons";
import { Spinner } from "@/components/ui/form";
import { api } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { safeInternalPath } from "@/lib/safe-path";
import { formatFecha, type RecetaDTO } from "@/schemas/receta";
import { RecetaSheet, type SheetSides } from "./RecetaSheet";
import { SheetViewport } from "./SheetViewport";
import { PrintTip } from "./PrintTip";

const SIDES: { value: SheetSides; label: string }[] = [
  { value: "both", label: "Ambos" },
  { value: "front", label: "Frente" },
  { value: "back", label: "Reverso" },
];


/** Espera fuentes e imágenes (logo) antes de imprimir para que nada salga incompleto. */
async function waitForAssets(root: HTMLElement | null) {
  await document.fonts.ready;
  const images = Array.from(root?.querySelectorAll("img") ?? []);
  await Promise.all(images.map((img) => (img.complete ? Promise.resolve() : img.decode().catch(() => undefined))));
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

export function PrintView({ id }: { id: string }) {
  const brand = useBrand();
  const router = useRouter();
  const params = useSearchParams();
  const [sides, setSides] = useState<SheetSides>(() => {
    const lado = params.get("lado");
    return lado === "front" || lado === "back" ? lado : "both";
  });
  const [preparing, setPreparing] = useState(false);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const autoPrinted = useRef(false);
  const from = safeInternalPath(params.get("from"), "/recetas", ["/login"]);
  const auto = params.get("auto") !== "0";

  const { data: receta, isError, error, refetch } = useQuery({
    queryKey: queryKeys.receta(id),
    queryFn: () => api<RecetaDTO>(`/api/recetas/${id}`),
  });

  const print = useCallback(async () => {
    setPreparing(true);
    try {
      await waitForAssets(sheetRef.current);
    } finally {
      setPreparing(false);
    }
    window.print();
  }, []);

  // Título del documento = nombre sugerido del PDF.
  useEffect(() => {
    if (receta) document.title = `Examen ${receta.nombre} ${formatFecha(receta.fecha).replaceAll("/", "-")}`;
  }, [receta]);

  // Al cerrar el diálogo de impresión, regresa al historial.
  useEffect(() => {
    if (!auto) return;
    const after = () => router.push("/recetas");
    window.addEventListener("afterprint", after);
    return () => window.removeEventListener("afterprint", after);
  }, [auto, router]);

  // Marca la hoja como lista (datos, fuentes y logo cargados) para cada combinación de receta y cara.
  const assetsKey = receta ? `${receta.id}:${receta.updatedAt}:${sides}` : null;
  useEffect(() => {
    if (!assetsKey) return;
    let cancelled = false;
    void waitForAssets(sheetRef.current).then(() => {
      if (!cancelled) setReadyKey(assetsKey);
    });
    return () => {
      cancelled = true;
    };
  }, [assetsKey]);
  const ready = assetsKey !== null && readyKey === assetsKey;

  // Impresión automática al cargar, sólo una vez y con todo listo.
  useEffect(() => {
    if (!ready || !auto || autoPrinted.current) return;
    autoPrinted.current = true;
    window.print();
  }, [ready, auto]);

  return (
    <main className="min-h-dvh print:min-h-0">
      {/* Sólo esta página: tamaño de papel por defecto A6 apaisado y sin márgenes. */}
      <style>{`@page { size: 148mm 105mm; margin: 0; }`}</style>

      <div className="print:hidden">
        <div className="double-rule bg-brand-surface">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
            <Link href={from} className="btn btn-ghost btn-sm">
              <ArrowLeftIcon size={17} />
              Regresar
            </Link>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-semibold">{receta ? `Imprimir examen de ${receta.nombre}` : "Cargando receta…"}</h1>
              {receta ? <p className="text-xs text-brand-muted">Examen del {formatFecha(receta.fecha)}</p> : null}
            </div>

            <fieldset className="flex items-center gap-2">
              <legend className="sr-only">Qué imprimir</legend>
              <span className="text-sm font-semibold text-brand-primary" aria-hidden>
                Imprimir:
              </span>
              <div className="inline-flex border border-brand-border bg-brand-surface p-0.5">
                {SIDES.map((s) => (
                  <label
                    key={s.value}
                    className={`relative inline-flex min-h-8 cursor-pointer items-center px-3 text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-accent ${
                      sides === s.value ? "bg-brand-primary text-brand-primary-fg" : "text-brand-primary hover:bg-brand-tint"
                    }`}
                  >
                    <input
                      type="radio"
                      name="lado"
                      value={s.value}
                      checked={sides === s.value}
                      onChange={() => setSides(s.value)}
                      className="sr-only"
                    />
                    {s.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <button type="button" className="btn btn-primary" onClick={() => void print()} disabled={!receta || preparing}>
              {preparing ? <Spinner /> : <PrinterIcon size={17} />}
              Imprimir
            </button>
          </div>
        </div>
        <div className="mx-auto max-w-5xl px-4 pt-4 sm:px-6">
          <PrintTip />
        </div>
      </div>

      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 print:m-0 print:max-w-none print:p-0">
        {isError ? (
          <div role="alert" className="panel mx-auto max-w-md p-6 text-center print:hidden">
            <p className="font-semibold text-brand-danger">{error.message}</p>
            <button type="button" className="btn btn-outline mt-4" onClick={() => void refetch()}>
              Reintentar
            </button>
          </div>
        ) : receta ? (
          <div ref={sheetRef} data-print-ready={ready ? "true" : "false"}>
            <SheetViewport max={1.6}>
              <RecetaSheet mode="print" brand={brand} values={receta} sides={sides} className="print:gap-0" />
            </SheetViewport>
          </div>
        ) : (
          <SheetSkeleton />
        )}
      </div>
    </main>
  );
}

function SheetSkeleton() {
  return (
    <div className="mx-auto flex flex-col items-center gap-6">
      <div className="skeleton aspect-[148/105] w-full max-w-[56rem]" />
    </div>
  );
}

export function PrintSkeleton() {
  return (
    <div className="min-h-dvh">
      <div className="double-rule bg-brand-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
          <div className="skeleton h-6 w-24" />
          <div className="skeleton h-6 w-48" />
          <div className="ml-auto skeleton h-9 w-28" />
        </div>
      </div>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <SheetSkeleton />
      </div>
    </div>
  );
}
