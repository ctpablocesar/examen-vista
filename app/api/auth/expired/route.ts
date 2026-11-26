import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/jwt";
import { getCurrentUser } from "@/lib/auth/session";
import { safeInternalPath } from "@/lib/safe-path";

/**
 * Sesión con JWT vigente pero ya inválida en la base (usuario desactivado, rol o
 * contraseña cambiados): borra la cookie y manda al login. Sin esto, el proxy
 * (que sólo ve el JWT) devolvería al usuario a /recetas en un bucle.
 * Si la sesión sigue siendo válida no se borra nada (evita cerrar sesiones ajenas con un enlace).
 */
export async function GET(request: NextRequest) {
  const next = safeInternalPath(request.nextUrl.searchParams.get("next"), "/recetas", ["/login", "/api"]);
  let user = null;
  try {
    user = await getCurrentUser();
  } catch {
    user = null;
  }
  if (user) return NextResponse.redirect(new URL(next, request.url));

  const login = new URL("/login", request.url);
  login.searchParams.set("expirada", "1");
  if (next !== "/recetas") login.searchParams.set("next", next);
  const response = NextResponse.redirect(login);
  response.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
