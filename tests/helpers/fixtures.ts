import bcrypt from "bcryptjs";
import type { Types } from "mongoose";
import { SESSION_COOKIE, signSession } from "@/lib/auth/jwt";
import type { Role } from "@/lib/permissions";
import { defaultSettingsDoc } from "@/lib/settings-defaults";
import { Receta } from "@/models/Receta";
import { Settings } from "@/models/Settings";
import { User } from "@/models/User";
import { emptyReceta, type RecetaInput } from "@/schemas/receta";
import { cookieStore } from "./request";

export const PASSWORD = "Prueba2026";

export async function createUser(overrides: { username?: string; name?: string; role?: Role; active?: boolean; password?: string } = {}) {
  const role = overrides.role ?? "operador";
  const username = overrides.username ?? `${role}-${Math.random().toString(36).slice(2, 8)}`;
  return User.create({
    name: overrides.name ?? `Usuario ${username}`,
    username,
    role,
    active: overrides.active ?? true,
    // Costo bajo sólo para velocidad; el login usa bcrypt.compare real.
    passwordHash: await bcrypt.hash(overrides.password ?? PASSWORD, 4),
  });
}

/** Deja en el almacén de cookies una sesión firmada como la emitiría /api/auth/login. */
export async function loginAs(user: { _id: unknown; name: string; username: string; role: string; tokenVersion?: number | null }) {
  const token = await signSession({
    sub: String(user._id),
    name: user.name,
    username: user.username,
    role: user.role as Role,
    tv: user.tokenVersion ?? 0,
  });
  cookieStore.set(SESSION_COOKIE, token);
  return token;
}

export async function seedSettings(overrides: Record<string, unknown> = {}) {
  return Settings.create({ ...defaultSettingsDoc(), ...overrides });
}

export function recetaPayload(overrides: Partial<RecetaInput> = {}): RecetaInput {
  return emptyReceta({
    fecha: "2026-01-15",
    nombre: "Juan Pérez Rodríguez",
    tel: "618 811 62 25",
    rx: {
      od: { esf: "-1.25", cyl: "-0.50", eje: "180", add: "+2.00" },
      oi: { esf: "-1.50", cyl: "-0.75", eje: "170", add: "+2.00" },
    },
    micas: "BIF FT BLANCO",
    edad: "58",
    reviso: "Lic. Opt.",
    ...overrides,
  });
}

export async function insertReceta(createdBy: Types.ObjectId, overrides: Partial<RecetaInput> = {}) {
  const values = recetaPayload(overrides);
  return Receta.create({ ...values, fecha: new Date(`${values.fecha}T00:00:00.000Z`), createdBy });
}
