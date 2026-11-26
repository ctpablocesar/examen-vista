import { z } from "zod";
import { WORDMARK_FONTS } from "@/brand.config";
import { HEX_RE, normalizeHex } from "@/lib/theme";
import { requiredText, text } from "./common";

const hex = z
  .string()
  .trim()
  .regex(HEX_RE, "Color hex inválido (ej. #1E3270)")
  .transform(normalizeHex);

export const colorsSchema = z.object({
  primary: hex,
  primaryForeground: hex,
  accent: hex,
  background: hex,
  surface: hex,
  text: hex,
  border: hex,
  danger: hex,
  success: hex,
});

export const settingsSchema = z.object({
  brand: z.object({
    name: requiredText(60, "Escribe el nombre de la óptica"),
    tagline: text(80),
    wordmarkFont: z.enum(Object.keys(WORDMARK_FONTS) as [keyof typeof WORDMARK_FONTS, ...(keyof typeof WORDMARK_FONTS)[]]),
    useWordmark: z.boolean(),
  }),
  colors: colorsSchema,
  professional: z.object({
    name: requiredText(80, "Escribe el nombre del optometrista"),
    title: text(30),
    cedula: text(30),
    address: requiredText(100, "Escribe la dirección"),
    phone: requiredText(30, "Escribe el teléfono"),
    city: requiredText(60, "Escribe la ciudad"),
  }),
  micasOptions: z
    .array(requiredText(40, "La opción no puede quedar vacía"))
    .min(1, "Agrega al menos una opción")
    .max(12, "Máximo 12 opciones")
    .refine((list) => new Set(list.map((m) => m.toUpperCase())).size === list.length, "Hay opciones repetidas"),
  printFooter: text(120),
  printMode: z.enum(["color", "mono"]),
});

export type SettingsInput = z.input<typeof settingsSchema>;

export const LOGO_MAX_BYTES = 1024 * 1024;
export const LOGO_TYPES = ["image/png", "image/webp", "image/svg+xml"] as const;
