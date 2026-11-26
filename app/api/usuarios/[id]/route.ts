import { NextResponse, type NextRequest } from "next/server";
import { isValidObjectId } from "mongoose";
import { authorize, jsonError } from "@/lib/auth/session";
import { connectDB } from "@/lib/db";
import { fieldErrors, readJson } from "@/lib/http";
import { User } from "@/models/User";
import { updateUserSchema } from "@/schemas/usuario";
import { toUserDTO } from "@/lib/users";

export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/usuarios/[id]">) {
  const auth = await authorize("usuarios:manage");
  if (!auth.ok) return auth.response;

  const { id } = await ctx.params;
  if (!isValidObjectId(id)) return jsonError(404, "No encontramos este usuario");

  const parsed = updateUserSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "Revisa los campos marcados", { fieldErrors: fieldErrors(parsed.error) });
  const changes = parsed.data;

  await connectDB();
  const user = await User.findById(id);
  if (!user) return jsonError(404, "No encontramos este usuario");

  const isSelf = String(user._id) === auth.user.id;
  if (isSelf && (changes.active === false || changes.role === "operador")) {
    return jsonError(400, "No puedes desactivarte ni quitarte el rol de administrador a ti mismo.");
  }

  const losesAdmin = user.role === "admin" && user.active && (changes.active === false || changes.role === "operador");
  const lastAdminError = () => jsonError(400, "Debe quedar al menos un administrador activo.");
  if (losesAdmin && (await User.countDocuments({ role: "admin", active: true })) <= 1) return lastAdminError();

  const previous = { role: user.role, active: user.active };
  const revokes = (changes.role !== undefined && changes.role !== user.role) || (changes.active !== undefined && changes.active !== user.active);
  user.set(changes);
  if (revokes) user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  await user.save();

  // Dos cambios simultáneos podrían dejar el sistema sin administradores: se revierte.
  if (losesAdmin && (await User.countDocuments({ role: "admin", active: true })) === 0) {
    await User.updateOne({ _id: user._id }, { $set: previous });
    return lastAdminError();
  }
  return NextResponse.json(toUserDTO(user.toObject()), { headers: { "Cache-Control": "private, no-store" } });
}
