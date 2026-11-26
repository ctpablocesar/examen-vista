import "server-only";
import type { NextRequest } from "next/server";
import type { z } from "zod";

export function clientIp(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

/** Convierte los errores de Zod en { "rx.od.esf": "mensaje" } para mostrarlos por campo. */
export function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    out[key] ??= issue.message;
  }
  return out;
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

/** Escapa una cadena para usarla dentro de una expresión regular. */
export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const ACCENTS: Record<string, string> = {
  a: "[aáàä]",
  e: "[eéèë]",
  i: "[iíìï]",
  o: "[oóòö]",
  u: "[uúùü]",
  n: "[nñ]",
};

/** Regex insensible a acentos: "garcia" encuentra "García". */
export function accentInsensitive(value: string) {
  return escapeRegex(value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase())
    .split("")
    .map((ch) => ACCENTS[ch] ?? ch)
    .join("");
}
