import type { BrandColors, BrandProfessional, PrintMode, WordmarkFont } from "@/brand.config";

/** Marca ya resuelta (valores por defecto + Settings), segura para enviar al cliente. */
export type Brand = {
  name: string;
  tagline: string;
  logoUrl: string | null;
  hasUploadedLogo: boolean;
  useWordmark: boolean;
  wordmarkFont: WordmarkFont;
  colors: BrandColors;
  professional: Required<BrandProfessional>;
  micasOptions: string[];
  printFooter: string;
  printMode: PrintMode;
  updatedAt: string | null;
};
