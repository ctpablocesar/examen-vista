import { Allura, Archivo, Dancing_Script, Great_Vibes, Pacifico, Satisfy } from "next/font/google";

/** Tipografía de interfaz y de la hoja: grotesca con eje de anchura (la hoja usa la versión condensada). */
export const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

// Fuentes script para el logotipo textual. Sólo se descarga la que realmente se usa.
const greatVibes = Great_Vibes({ subsets: ["latin"], weight: "400", variable: "--font-wm-great-vibes", preload: false });
const dancing = Dancing_Script({ subsets: ["latin"], weight: "700", variable: "--font-wm-dancing-script", preload: false });
const allura = Allura({ subsets: ["latin"], weight: "400", variable: "--font-wm-allura", preload: false });
const pacifico = Pacifico({ subsets: ["latin"], weight: "400", variable: "--font-wm-pacifico", preload: false });
const satisfy = Satisfy({ subsets: ["latin"], weight: "400", variable: "--font-wm-satisfy", preload: false });

export const fontVariables = [archivo, greatVibes, dancing, allura, pacifico, satisfy]
  .map((f) => f.variable)
  .join(" ");
