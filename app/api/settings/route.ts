import { NextResponse, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { authorize, jsonError } from "@/lib/auth/session";
import { BRAND_TAG, getBrand } from "@/lib/brand";
import { connectDB } from "@/lib/db";
import { fieldErrors, readJson } from "@/lib/http";
import { readResolvedBrand } from "@/lib/settings-service";
import { Settings, SETTINGS_KEY } from "@/models/Settings";
import { settingsSchema } from "@/schemas/settings";

/** Marca pública (sin datos sensibles): la usan el login y la vista previa. */
export async function GET() {
  const brand = await getBrand();
  return NextResponse.json(brand, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: NextRequest) {
  const auth = await authorize("settings:manage");
  if (!auth.ok) return auth.response;

  const parsed = settingsSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "Revisa los campos marcados", { fieldErrors: fieldErrors(parsed.error) });
  }
  const { brand, ...rest } = parsed.data;

  await connectDB();
  await Settings.updateOne(
    { key: SETTINGS_KEY },
    {
      $set: {
        "brand.name": brand.name,
        "brand.tagline": brand.tagline,
        "brand.wordmarkFont": brand.wordmarkFont,
        "brand.useWordmark": brand.useWordmark,
        ...rest,
        updatedBy: auth.user.id,
      },
      $setOnInsert: { key: SETTINGS_KEY },
    },
    { upsert: true },
  );

  revalidateTag(BRAND_TAG, { expire: 0 });
  return NextResponse.json(await readResolvedBrand());
}
