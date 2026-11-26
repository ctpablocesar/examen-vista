import { mkdirSync } from "node:fs";
import { request } from "@playwright/test";
import { BASE_URL, USERS } from "./data";

export const AUTH = { admin: "tests/e2e/.auth/admin.json", operador: "tests/e2e/.auth/operador.json" };

/** Inicia sesión una vez por rol y guarda las cookies para reutilizarlas. */
export default async function globalSetup() {
  if (!process.env.E2E_MONGO_URI) throw new Error("Ejecuta las pruebas E2E con `pnpm test:e2e` (arranca la base en memoria y el servidor).");
  mkdirSync("tests/e2e/.auth", { recursive: true });
  for (const role of ["admin", "operador"] as const) {
    const ctx = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { "x-forwarded-for": `10.200.0.${role === "admin" ? 1 : 2}` } });
    const res = await ctx.post("/api/auth/login", { data: { username: USERS[role].username, password: USERS[role].password } });
    if (!res.ok()) throw new Error(`No se pudo iniciar sesión como ${role}: ${res.status()} ${await res.text()}`);
    await ctx.storageState({ path: AUTH[role] });
    await ctx.dispose();
  }
}
