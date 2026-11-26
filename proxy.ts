import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/jwt";
import { can, PAGE_PERMISSIONS } from "@/lib/permissions";

const PUBLIC_PAGES = ["/login"];
const PUBLIC_API = ["/api/auth/login", "/api/auth/expired", "/api/brand/", "/api/settings"];

function isPublicApi(pathname: string, method: string) {
  if (pathname === "/api/settings") return method === "GET";
  return PUBLIC_API.some((p) => pathname === p || (p.endsWith("/") && pathname.startsWith(p)));
}

/**
 * Primera capa de permisos: sesión válida y rol por ruta.
 * Cada route handler vuelve a verificar contra la base de datos.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);

  if (isApi) {
    if (isPublicApi(pathname, request.method)) return NextResponse.next();
    if (!session) {
      return NextResponse.json({ error: "Tu sesión expiró. Inicia sesión de nuevo." }, { status: 401 });
    }
    if (pathname.startsWith("/api/usuarios") && !can(session.role, "usuarios:manage")) {
      return NextResponse.json({ error: "Tu usuario no tiene permiso para esta acción." }, { status: 403 });
    }
    return NextResponse.next();
  }

  if (PUBLIC_PAGES.includes(pathname)) {
    if (session) return NextResponse.redirect(new URL("/recetas", request.url));
    return NextResponse.next();
  }

  if (!session) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  const rule = PAGE_PERMISSIONS.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));
  if (rule && !can(session.role, rule.permission)) {
    return NextResponse.redirect(new URL("/recetas", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|fonts/).*)"],
};
