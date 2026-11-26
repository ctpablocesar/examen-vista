import "server-only";
import { createHash } from "node:crypto";
import { LoginAttempt } from "@/models/LoginAttempt";

const WINDOW_MS = 15 * 60 * 1000;
/** Fallos permitidos por ventana de 15 min para cada tipo de llave. */
export const LOGIN_LIMITS = {
  pair: 5, // mismo usuario desde la misma IP
  ip: 30, // cualquier usuario desde una IP
  // Mismo usuario desde cualquier IP: frena ataques que rotan o falsifican la IP
  // (p. ej. x-forwarded-for en un servidor sin proxy de confianza).
  user: 20,
} as const;

type Kind = keyof typeof LOGIN_LIMITS;

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

function keys(ip: string, username: string): Record<Kind, string> {
  return { pair: hash(`pair:${ip}:${username}`), ip: hash(`ip:${ip}`), user: hash(`user:${username}`) };
}

/**
 * Límite de intentos de login guardado en MongoDB (funciona con varias instancias
 * serverless). Las llaves se guardan como hash para no almacenar IPs ni usuarios.
 */
export async function checkLoginRateLimit(ip: string, username: string) {
  const k = keys(ip, username);
  const docs = await LoginAttempt.find({ key: { $in: Object.values(k) }, expiresAt: { $gt: new Date() } }).lean();
  const exceeded = (Object.keys(k) as Kind[])
    .map((kind) => ({ kind, doc: docs.find((d) => d.key === k[kind]) }))
    .filter(({ kind, doc }) => (doc?.count ?? 0) >= LOGIN_LIMITS[kind]);
  const blocked = exceeded.length > 0;
  const until = exceeded.map(({ doc }) => doc!.expiresAt.getTime());
  const retryAfter = blocked ? Math.max(1, Math.ceil((Math.max(...until) - Date.now()) / 1000)) : 0;
  return { blocked, retryAfter };
}

export async function registerLoginFailure(ip: string, username: string) {
  const k = keys(ip, username);
  const expiresAt = new Date(Date.now() + WINDOW_MS);
  await Promise.all(
    Object.values(k).map(async (key) => {
      const updated = await LoginAttempt.findOneAndUpdate(
        { key, expiresAt: { $gt: new Date() } },
        { $inc: { count: 1 } },
        { returnDocument: "after" },
      );
      if (!updated) {
        await LoginAttempt.findOneAndUpdate(
          { key },
          { $set: { count: 1, expiresAt } },
          { upsert: true },
        );
      }
    }),
  );
}

export async function clearLoginFailures(ip: string, username: string) {
  const k = keys(ip, username);
  await LoginAttempt.deleteOne({ key: k.pair });
}
