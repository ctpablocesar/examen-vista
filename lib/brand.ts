import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { brandConfig, WORDMARK_FONTS, type WordmarkFont } from "@/brand.config";
import { connectDB, hasDatabase } from "@/lib/db";
import { sanitizeColors } from "@/lib/theme";
import { Settings, SETTINGS_KEY, type SettingsDoc } from "@/models/Settings";
import type { Brand } from "@/lib/brand-types";

export const BRAND_TAG = "settings";

const pick = (value: string | undefined | null, fallback: string) => {
  const v = value?.trim();
  return v ? v : fallback;
};

/** Campos opcionales: si están guardados (aunque sea vacíos) mandan sobre el valor por defecto. */
const optional = (value: string | undefined | null, fallback: string) =>
  typeof value === "string" ? value.trim() : fallback;

export function resolveBrand(doc: Partial<SettingsDoc> | null): Brand {
  const d = brandConfig;
  const font = doc?.brand?.wordmarkFont;
  const logo = doc?.brand?.logo;
  const uploaded = Boolean(logo?.hash);
  const logoUrl = uploaded ? `/api/brand/logo?v=${logo!.hash}` : (d.logoUrl ?? null);
  const micas = (doc?.micasOptions ?? []).map((m) => m.trim()).filter(Boolean);

  return {
    name: pick(doc?.brand?.name, d.name),
    tagline: optional(doc?.brand?.tagline, d.tagline ?? ""),
    logoUrl,
    hasUploadedLogo: uploaded,
    useWordmark: Boolean(doc?.brand?.useWordmark) || !logoUrl,
    wordmarkFont: font && font in WORDMARK_FONTS ? (font as WordmarkFont) : d.wordmarkFont,
    colors: sanitizeColors(doc?.colors, d.colors),
    professional: {
      name: pick(doc?.professional?.name, d.professional.name),
      title: pick(doc?.professional?.title, d.professional.title),
      cedula: optional(doc?.professional?.cedula, d.professional.cedula ?? ""),
      address: pick(doc?.professional?.address, d.professional.address),
      phone: pick(doc?.professional?.phone, d.professional.phone),
      city: pick(doc?.professional?.city, d.professional.city),
    },
    micasOptions: micas.length ? micas : d.micasOptions,
    printFooter: optional(doc?.printFooter, d.printFooter ?? ""),
    printMode: doc?.printMode === "mono" || doc?.printMode === "color" ? doc.printMode : d.printMode,
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

/**
 * Marca efectiva de esta óptica. Cacheada con la etiqueta "settings"; al guardar
 * /configuracion se invalida con revalidateTag. Si no hay base de datos disponible
 * (por ejemplo en un build sin MONGODB_URI) usa brand.config.ts y reintenta pronto.
 */
export async function getBrand(): Promise<Brand> {
  "use cache";
  cacheTag(BRAND_TAG);

  if (!hasDatabase()) {
    cacheLife("minutes");
    return resolveBrand(null);
  }
  try {
    await connectDB();
    const doc = await Settings.findOne({ key: SETTINGS_KEY })
      .select("-brand.logo.data")
      .lean<SettingsDoc>();
    cacheLife("days");
    return resolveBrand(doc);
  } catch {
    console.warn("[brand] No se pudo leer Settings; usando valores por defecto");
    cacheLife("minutes");
    return resolveBrand(null);
  }
}
