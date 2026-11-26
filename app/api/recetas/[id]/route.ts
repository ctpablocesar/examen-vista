import { NextResponse, type NextRequest } from "next/server";
import { isValidObjectId } from "mongoose";
import { authorize, jsonError } from "@/lib/auth/session";
import { getBrand } from "@/lib/brand";
import { connectDB } from "@/lib/db";
import { fieldErrors, readJson } from "@/lib/http";
import { getReceta, toRecetaDoc } from "@/lib/recetas";
import { Receta } from "@/models/Receta";
import { recetaSchema } from "@/schemas/receta";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(_request: NextRequest, ctx: RouteContext<"/api/recetas/[id]">) {
  const auth = await authorize("receta:read");
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  const receta = await getReceta(id);
  if (!receta) return jsonError(404, "No encontramos esta receta");
  return NextResponse.json(receta, { headers: noStore });
}

export async function PUT(request: NextRequest, ctx: RouteContext<"/api/recetas/[id]">) {
  const auth = await authorize("receta:update");
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  if (!isValidObjectId(id)) return jsonError(404, "No encontramos esta receta");

  const parsed = recetaSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "Revisa los campos marcados", { fieldErrors: fieldErrors(parsed.error) });
  }

  await connectDB();
  const current = await Receta.findById(id).select("micas").lean();
  if (!current) return jsonError(404, "No encontramos esta receta");

  const micas = parsed.data.micas;
  const brand = await getBrand();
  const inCatalog = brand.micasOptions.some((m) => m.toUpperCase() === micas.toUpperCase());
  if (micas && !inCatalog && micas !== current.micas) {
    return jsonError(400, "Revisa los campos marcados", { fieldErrors: { micas: "Elige una opción del catálogo" } });
  }

  await Receta.updateOne({ _id: id }, { $set: { ...toRecetaDoc(parsed.data), updatedBy: auth.user.id } });
  return NextResponse.json(await getReceta(id), { headers: noStore });
}

export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/recetas/[id]">) {
  const auth = await authorize("receta:delete");
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  if (!isValidObjectId(id)) return jsonError(404, "No encontramos esta receta");
  await connectDB();
  const result = await Receta.deleteOne({ _id: id });
  if (result.deletedCount === 0) return jsonError(404, "No encontramos esta receta");
  return NextResponse.json({ ok: true }, { headers: noStore });
}
