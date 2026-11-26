import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/auth/jwt";
import { checkLoginRateLimit, clearLoginFailures, registerLoginFailure } from "@/lib/auth/rate-limit";
import { jsonError } from "@/lib/auth/session";
import { connectDB } from "@/lib/db";
import { clientIp, fieldErrors, readJson } from "@/lib/http";
import type { Role } from "@/lib/permissions";
import { User } from "@/models/User";
import { loginSchema } from "@/schemas/auth";

// Hash ficticio para que el tiempo de respuesta no revele si el usuario existe.
const DUMMY_HASH = "$2b$12$3URhHVHpIoETPTQa1HglFu/XtT5oztU2HfJkONEW6rbWGRqyu1/C2";

export async function POST(request: NextRequest) {
  const parsed = loginSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return jsonError(400, "Revisa los datos", { fieldErrors: fieldErrors(parsed.error) });
  }
  const { username, password } = parsed.data;
  const ip = clientIp(request);

  try {
    await connectDB();
  } catch {
    return jsonError(503, "No se pudo conectar con la base de datos");
  }

  const limit = await checkLoginRateLimit(ip, username);
  if (limit.blocked) {
    const minutes = Math.ceil(limit.retryAfter / 60);
    return NextResponse.json(
      { error: `Demasiados intentos. Espera ${minutes} min e inténtalo de nuevo.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  const user = await User.findOne({ username }).select("+passwordHash").lean();
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !valid || !user.active) {
    await registerLoginFailure(ip, username);
    const message = user && valid && !user.active ? "Tu usuario está desactivado. Habla con el administrador." : "Usuario o contraseña incorrectos";
    return jsonError(401, message);
  }

  await clearLoginFailures(ip, username);
  const token = await signSession({
    sub: String(user._id),
    name: user.name,
    username: user.username,
    role: user.role as Role,
    tv: user.tokenVersion ?? 0,
  });

  const response = NextResponse.json({
    user: { id: String(user._id), name: user.name, username: user.username, role: user.role },
  });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}
