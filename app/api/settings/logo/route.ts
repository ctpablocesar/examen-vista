import { NextResponse, type NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { authorize, jsonError } from "@/lib/auth/session";
import { BRAND_TAG } from "@/lib/brand";
import { connectDB } from "@/lib/db";
import { readResolvedBrand, validateLogo } from "@/lib/settings-service";
import { Settings, SETTINGS_KEY } from "@/models/Settings";
import { LOGO_MAX_BYTES } from "@/schemas/settings";

export async function POST(request: NextRequest) {
  const auth = await authorize("settings:manage");
  if (!auth.ok) return auth.response;

  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > LOGO_MAX_BYTES + 64 * 1024) return jsonError(413, "El logo debe pesar 1 MB o menos");

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return jsonError(400, "No se recibió ningún archivo");
  }
  if (!(file instanceof File)) return jsonError(400, "No se recibió ningún archivo");
  if (file.size > LOGO_MAX_BYTES) return jsonError(413, "El logo debe pesar 1 MB o menos");

  const result = validateLogo(Buffer.from(await file.arrayBuffer()), file.type);
  if (!result.ok) return jsonError(400, result.error);

  await connectDB();
  await Settings.updateOne(
    { key: SETTINGS_KEY },
    {
      $set: {
        "brand.logo": { data: result.data, mimeType: result.mimeType, hash: result.hash },
        "brand.useWordmark": false,
        updatedBy: auth.user.id,
      },
      $setOnInsert: { key: SETTINGS_KEY },
    },
    { upsert: true },
  );
  revalidateTag(BRAND_TAG, { expire: 0 });
  return NextResponse.json(await readResolvedBrand());
}

export async function DELETE() {
  const auth = await authorize("settings:manage");
  if (!auth.ok) return auth.response;

  await connectDB();
  await Settings.updateOne(
    { key: SETTINGS_KEY },
    { $set: { "brand.logo": null, updatedBy: auth.user.id } },
  );
  revalidateTag(BRAND_TAG, { expire: 0 });
  return NextResponse.json(await readResolvedBrand());
}
