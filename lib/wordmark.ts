import type { WordmarkFont } from "@/brand.config";

export const WORDMARK_FONT_VARS: Record<WordmarkFont, string> = {
  "great-vibes": "var(--font-wm-great-vibes)",
  "dancing-script": "var(--font-wm-dancing-script)",
  allura: "var(--font-wm-allura)",
  pacifico: "var(--font-wm-pacifico)",
  satisfy: "var(--font-wm-satisfy)",
};

/** Factor de escala del logotipo textual según la longitud del nombre, para que quepa en la cabecera. */
export function wordmarkScale(name: string) {
  return Math.max(0.5, Math.min(1, 14 / Math.max(name.length, 1)));
}
