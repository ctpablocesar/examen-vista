import { NextResponse, type NextRequest } from "next/server";
import { authorize, jsonError } from "@/lib/auth/session";
import { getBrand } from "@/lib/brand";
import { connectDB } from "@/lib/db";
import { fieldErrors, readJson } from "@/lib/http";
import { listRecetas, toRecetaDoc } from "@/lib/recetas";
import { Receta } from "@/models/Receta";
import { recetaListQuerySchema, recetaSchema } from "@/schemas/receta";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: NextRequest) {
  const auth = await authorize("receta:read");
  if (!auth.ok) return auth.response;

  const parsed = recetaListQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return jsonError(400, "Filtros inválidos", { fieldErrors: fieldErrors(parsed.error) });

  const data = await listRecetas(parsed.data);
  return NextResponse.json(data, { headers: noStore });
}

export async function POST(request: NextRequest) {
  const auth = await authorize("receta:create");
  if (!auth.ok) return auth.response;

  const parsed = recetaSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "Revisa los campos marcados", { fieldErrors: fieldErrors(parsed.error) });
  }

  const brand = await getBrand();
  const micas = parsed.data.micas;
  if (micas && !brand.micasOptions.some((m) => m.toUpperCase() === micas.toUpperCase())) {
    return jsonError(400, "Revisa los campos marcados", { fieldErrors: { micas: "Elige una opción del catálogo" } });
  }

  await connectDB();
  const doc = await Receta.create({ ...toRecetaDoc(parsed.data), createdBy: auth.user.id });
  return NextResponse.json({ id: String(doc._id) }, { status: 201, headers: noStore });
}
