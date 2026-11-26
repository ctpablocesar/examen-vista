import type { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Settings, SETTINGS_KEY, type SettingsDoc } from "@/models/Settings";

export async function GET(request: NextRequest) {
  try {
    await connectDB();
  } catch {
    return new Response(null, { status: 503 });
  }
  const doc = await Settings.findOne({ key: SETTINGS_KEY }).select("brand.logo").lean<SettingsDoc>();
  const logo = doc?.brand?.logo;
  if (!logo?.data) return new Response(null, { status: 404 });

  const etag = `"${logo.hash}"`;
  const versioned = request.nextUrl.searchParams.get("v") === logo.hash;
  const headers = {
    ETag: etag,
    "Content-Type": logo.mimeType,
    "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=60, must-revalidate",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
  };

  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(Buffer.from(logo.data, "base64"), { headers });
}
