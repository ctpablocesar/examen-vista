import type { BrandColors, PrintMode } from "@/brand.config";

export const HEX_RE = /^#(?:[0-9a-fA-F]{3}){1,2}$/;

export function isHex(value: unknown): value is string {
  return typeof value === "string" && HEX_RE.test(value);
}

export function normalizeHex(value: string): string {
  let hex = value.trim().replace("#", "");
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  return `#${hex.toUpperCase()}`;
}

function toRgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex).slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function toHex([r, g, b]: [number, number, number]) {
  return `#${[r, g, b]
    .map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

function luminance(hex: string) {
  const [r, g, b] = toRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Oscurece (o aclara) un color hasta lograr el contraste pedido contra el fondo dado. */
export function ensureContrast(color: string, against: string, min = 4.5) {
  if (contrastRatio(color, against) >= min) return normalizeHex(color);
  const darken = luminance(against) > 0.5;
  let rgb = toRgb(color);
  for (let i = 0; i < 40 && contrastRatio(toHex(rgb), against) < min; i++) {
    rgb = rgb.map((v) => (darken ? v * 0.9 : v + (255 - v) * 0.12)) as [number, number, number];
  }
  return toHex(rgb);
}

/** Paleta saneada: cualquier valor que no sea hex válido se reemplaza por el de respaldo. */
export function sanitizeColors(input: Partial<BrandColors> | undefined, fallback: BrandColors): BrandColors {
  const out = { ...fallback };
  for (const key of Object.keys(fallback) as (keyof BrandColors)[]) {
    const value = input?.[key];
    if (isHex(value)) out[key] = normalizeHex(value);
  }
  return out;
}

/** Mezcla lineal en sRGB: weight = proporción de `a`. */
export function mixHex(a: string, b: string, weight: number) {
  const ra = toRgb(a);
  const rb = toRgb(b);
  return toHex(ra.map((v, i) => v * weight + rb[i] * (1 - weight)) as [number, number, number]);
}

/**
 * Texto secundario: mezcla del texto con la hoja, reforzada hasta cumplir 4.5:1
 * contra el fondo y contra la hoja (WCAG AA para texto normal).
 */
export function mutedColor(c: BrandColors, min = 4.5) {
  for (let w = 0.64; w < 1; w += 0.02) {
    const candidate = mixHex(c.text, c.surface, w);
    if (contrastRatio(candidate, c.background) >= min && contrastRatio(candidate, c.surface) >= min) return candidate;
  }
  return normalizeHex(c.text);
}

const PAPER = "#FFFFFF";

/** Variables CSS del tema. Sólo recibe colores ya validados como hex. */
export function themeVariables(colors: BrandColors, printMode: PrintMode): Record<string, string> {
  const printPrimary = printMode === "mono" ? "#000000" : ensureContrast(colors.primary, PAPER, 4.5);
  const printInk = printMode === "mono" ? "#000000" : ensureContrast(colors.text, PAPER, 7);
  return {
    "--brand-primary": colors.primary,
    "--brand-primary-foreground": colors.primaryForeground,
    "--brand-accent": colors.accent,
    "--brand-background": colors.background,
    "--brand-surface": colors.surface,
    "--brand-text": colors.text,
    "--brand-border": colors.border,
    "--brand-danger": colors.danger,
    "--brand-success": colors.success,
    "--brand-muted": mutedColor(colors),
    "--brand-print-primary": printPrimary,
    "--brand-print-ink": printInk,
    "--brand-scheme": luminance(colors.background) < 0.3 ? "dark" : "light",
  };
}

export function themeCss(colors: BrandColors, printMode: PrintMode, selector = ":root") {
  const vars = themeVariables(colors, printMode);
  const body = Object.entries(vars)
    .filter(([k]) => k !== "--brand-scheme")
    .map(([k, v]) => `${k}:${v};`)
    .join("");
  return `${selector}{${body}color-scheme:${vars["--brand-scheme"]};}`;
}

export type ContrastCheck = {
  id: string;
  label: string;
  ratio: number;
  min: number;
  ok: boolean;
};

/** Pares de colores que deben cumplir WCAG AA (4.5 texto normal, 3 para elementos gráficos). */
export function contrastChecks(c: BrandColors): ContrastCheck[] {
  const pairs: [string, string, string, string, number][] = [
    ["text-bg", "Texto sobre fondo", c.text, c.background, 4.5],
    ["text-surface", "Texto sobre hoja", c.text, c.surface, 4.5],
    ["muted-bg", "Texto secundario", mutedColor(c), c.background, 4.5],
    ["primary-surface", "Etiquetas sobre hoja", c.primary, c.surface, 4.5],
    ["primaryfg-primary", "Texto de botones", c.primaryForeground, c.primary, 4.5],
    ["border-surface", "Líneas sobre hoja", c.border, c.surface, 1.5],
    ["accent-surface", "Foco y resaltado", c.accent, c.surface, 3],
    ["danger-surface", "Mensajes de error", c.danger, c.surface, 4.5],
    ["success-surface", "Mensajes de éxito", c.success, c.surface, 3],
  ];
  return pairs.map(([id, label, fg, bg, min]) => {
    const ratio = contrastRatio(fg, bg);
    return { id, label, ratio, min, ok: ratio >= min };
  });
}
