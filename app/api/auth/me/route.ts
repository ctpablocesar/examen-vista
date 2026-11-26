import { NextResponse } from "next/server";
import { authorize } from "@/lib/auth/session";

export async function GET() {
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  return NextResponse.json({ user: auth.user }, { headers: { "Cache-Control": "no-store" } });
}
