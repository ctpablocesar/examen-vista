"use client";

import { createContext, useContext, type ReactNode } from "react";

export type SheetMode = "edit" | "readonly" | "print";

export type FieldBinding = {
  value: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  error?: string;
};

export type SheetBinder = (name: string, render: (binding: FieldBinding) => ReactNode) => ReactNode;

type SheetContextValue = { mode: SheetMode; bind: SheetBinder };

const SheetContext = createContext<SheetContextValue | null>(null);

export function SheetProvider({ mode, bind, children }: SheetContextValue & { children: ReactNode }) {
  return <SheetContext value={{ mode, bind }}>{children}</SheetContext>;
}

export function useSheet() {
  const ctx = useContext(SheetContext);
  if (!ctx) throw new Error("useSheet debe usarse dentro de <RecetaSheet>");
  return ctx;
}

export function getPath(obj: unknown, path: string): string {
  let current: unknown = obj;
  for (const key of path.split(".")) {
    if (current == null || typeof current !== "object") return "";
    current = (current as Record<string, unknown>)[key];
  }
  return typeof current === "string" ? current : current == null ? "" : String(current);
}

/** Binder de sólo lectura a partir de un objeto de valores. */
export function readonlyBinder(values: unknown): SheetBinder {
  return (name, render) => render({ value: getPath(values, name) });
}

export const fieldId = (name: string) => `rs-${name.replace(/\./g, "-")}`;
