/* eslint-disable @next/next/no-img-element -- el logo viene de /api/brand/logo con su propio caché */
import type { CSSProperties } from "react";
import type { Brand } from "@/lib/brand-types";
import { WORDMARK_FONT_VARS, wordmarkScale } from "@/lib/wordmark";

type Props = {
  brand: Pick<Brand, "name" | "tagline" | "logoUrl" | "useWordmark" | "wordmarkFont">;
  /** Tamaño máximo del logotipo textual (en pt o rem según `unit`). */
  size?: number;
  unit?: "pt" | "rem";
  className?: string;
  imgClassName?: string;
  showTagline?: boolean;
};

/** Logo de la óptica: imagen subida o logotipo textual en fuente script. */
export function BrandMark({ brand, size = 22, unit = "pt", className = "", imgClassName = "", showTagline = true }: Props) {
  if (brand.logoUrl && !brand.useWordmark) {
    return (
      <span className={`inline-flex flex-col ${className}`}>
        <img src={brand.logoUrl} alt={brand.name} className={`block h-full w-auto object-contain object-left ${imgClassName}`} />
      </span>
    );
  }
  const fontSize = `${(size * wordmarkScale(brand.name)).toFixed(2)}${unit}`;
  const style: CSSProperties = { fontFamily: `${WORDMARK_FONT_VARS[brand.wordmarkFont]}, cursive`, fontSize };
  return (
    <span className={`inline-flex flex-col leading-none ${className}`}>
      <span className="wordmark whitespace-nowrap text-brand-primary" style={style}>
        {brand.name}
      </span>
      {showTagline && brand.tagline ? (
        <span className="mt-[0.35em] font-medium tracking-wide text-brand-muted" style={{ fontSize: unit === "pt" ? "5.5pt" : "0.75rem" }}>
          {brand.tagline}
        </span>
      ) : null}
    </span>
  );
}
