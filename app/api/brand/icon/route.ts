import { getBrand } from "@/lib/brand";

/** Favicon generado con la inicial y el color primario de la óptica (cuando no hay logo subido). */
export async function GET() {
  const brand = await getBrand();
  const initial = (brand.name.replace(/^(ópticas?|optica?s?)\s+/i, "").trim()[0] ?? "O").toUpperCase();
  const safeInitial = initial.replace(/[^\p{L}\p{N}]/gu, "O");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${brand.colors.primary}"/><rect x="5" y="5" width="54" height="54" rx="8" fill="none" stroke="${brand.colors.primaryForeground}" stroke-opacity=".55" stroke-width="2"/><text x="32" y="45" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="38" fill="${brand.colors.primaryForeground}">${safeInitial}</text></svg>`;
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=300" },
  });
}
