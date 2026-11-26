import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { authorize } from "@/lib/auth/session";
import { BRAND_TAG } from "@/lib/brand";
import { connectDB } from "@/lib/db";
import { defaultSettingsDoc, readResolvedBrand } from "@/lib/settings-service";
import { Settings, SETTINGS_KEY } from "@/models/Settings";

export async function POST() {
  const auth = await authorize("settings:manage");
  if (!auth.ok) return auth.response;

  await connectDB();
  await Settings.replaceOne(
    { key: SETTINGS_KEY },
    { ...defaultSettingsDoc(), updatedBy: auth.user.id },
    { upsert: true },
  );
  revalidateTag(BRAND_TAG, { expire: 0 });
  return NextResponse.json(await readResolvedBrand());
}
