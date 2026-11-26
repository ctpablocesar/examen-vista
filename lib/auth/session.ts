import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { can, type Permission, type Role } from "@/lib/permissions";
import { User } from "@/models/User";
import { SESSION_COOKIE, verifySession } from "./jwt";

export type SessionUser = {
  id: string;
  name: string;
  username: string;
  role: Role;
};

/**
 * Usuario actual verificado contra la base de datos (no sólo el JWT),
 * para que un usuario desactivado o con rol cambiado pierda acceso de inmediato.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session) return null;
  await connectDB();
  const user = await User.findById(session.sub).lean();
  if (!user || !user.active) return null;
  // Sesión emitida antes de un cambio de contraseña, rol o estado: ya no es válida.
  if ((user.tokenVersion ?? 0) !== session.tv) return null;
  return { id: String(user._id), name: user.name, username: user.username, role: user.role as Role };
});

export function jsonError(status: number, message: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

type AuthResult = { ok: true; user: SessionUser } | { ok: false; response: NextResponse };

/** Para route handlers: verifica sesión y permiso. */
export async function authorize(permission?: Permission): Promise<AuthResult> {
  let user: SessionUser | null;
  try {
    user = await getCurrentUser();
  } catch {
    return { ok: false, response: jsonError(503, "No se pudo conectar con la base de datos") };
  }
  if (!user) return { ok: false, response: jsonError(401, "Tu sesión expiró. Inicia sesión de nuevo.") };
  if (permission && !can(user.role, permission)) {
    return { ok: false, response: jsonError(403, "Tu usuario no tiene permiso para esta acción.") };
  }
  return { ok: true, user };
}

/** Para server components: redirige si no hay sesión o permiso. */
export async function requirePageUser(permission?: Permission): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    // Con cookie (JWT vigente pero sesión revocada) hay que borrarla; si no, el proxy regresaría aquí.
    const hasCookie = (await cookies()).has(SESSION_COOKIE);
    redirect(hasCookie ? "/api/auth/expired" : "/login");
  }
  if (permission && !can(user.role, permission)) redirect("/recetas");
  return user;
}
