import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { isValidObjectId } from "mongoose";
import { authorize, jsonError } from "@/lib/auth/session";
import { connectDB } from "@/lib/db";
import { fieldErrors, readJson } from "@/lib/http";
import { User } from "@/models/User";
import { resetPasswordSchema } from "@/schemas/usuario";

export async function POST(request: NextRequest, ctx: RouteContext<"/api/usuarios/[id]/password">) {
  const auth = await authorize("usuarios:manage");
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  if (!isValidObjectId(id)) return jsonError(404, "No encontramos este usuario");

  const parsed = resetPasswordSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "Revisa la contraseña", { fieldErrors: fieldErrors(parsed.error) });

  await connectDB();
  const result = await User.updateOne({ _id: id }, { $set: { passwordHash: await bcrypt.hash(parsed.data.password, 12) }, $inc: { tokenVersion: 1 } });
  if (result.matchedCount === 0) return jsonError(404, "No encontramos este usuario");
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
