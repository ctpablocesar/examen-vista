import { jwtVerify, SignJWT } from "jose";
import type { Role } from "@/lib/permissions";

export const SESSION_COOKIE = "optica_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 8;

export type SessionPayload = {
  sub: string;
  name: string;
  username: string;
  role: Role;
  /** Versión de sesión del usuario al firmar (ver User.tokenVersion). */
  tv: number;
};

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
  }
  return new TextEncoder().encode(value);
}

export async function signSession(payload: SessionPayload) {
  return new SignJWT({ name: payload.name, username: payload.username, role: payload.role, tv: payload.tv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<(SessionPayload & { iat: number }) | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub || (payload.role !== "admin" && payload.role !== "operador")) return null;
    return {
      sub: payload.sub,
      name: String(payload.name ?? ""),
      username: String(payload.username ?? ""),
      role: payload.role,
      tv: typeof payload.tv === "number" ? payload.tv : 0,
      iat: payload.iat ?? 0,
    };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(maxAge = SESSION_TTL_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}
