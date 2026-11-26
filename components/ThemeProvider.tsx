import { themeCss } from "@/lib/theme";
import { WORDMARK_FONT_VARS } from "@/lib/wordmark";
import type { Brand } from "@/lib/brand-types";

/**
 * Inyecta las variables del tema en el servidor (sin parpadeo de colores).
 * Los colores ya vienen validados como hex por getBrand(); themeCss no acepta otra cosa.
 */
export function ThemeProvider({ brand }: { brand: Brand }) {
  const css =
    themeCss(brand.colors, brand.printMode) +
    `:root{--brand-wordmark-font:${WORDMARK_FONT_VARS[brand.wordmarkFont]};}`;
  return <style id="brand-theme" dangerouslySetInnerHTML={{ __html: css }} />;
}
