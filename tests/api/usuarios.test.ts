import { beforeEach, describe, expect, it } from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { GET as me } from "@/app/api/auth/me/route";
import * as usuarios from "@/app/api/usuarios/route";
import * as usuario from "@/app/api/usuarios/[id]/route";
import * as password from "@/app/api/usuarios/[id]/password/route";
import { User } from "@/models/User";
import type { UserDTO } from "@/schemas/usuario";
import { createUser, loginAs, PASSWORD } from "../helpers/fixtures";
import { cookieStore, ctx, json, makeRequest, withSession } from "../helpers/request";

let admin: Awaited<ReturnType<typeof createUser>>;

beforeEach(async () => {
  admin = await createUser({ username: "admin", role: "admin", name: "Admin" });
  await loginAs(admin);
});

const createReq = (body: unknown) => usuarios.POST(makeRequest("/api/usuarios", { method: "POST", body }));
const patch = (id: string, body: unknown) => usuario.PATCH(makeRequest(`/api/usuarios/${id}`, { method: "PATCH", body }), ctx({ id }));
const reset = (id: string, pwd: string) => password.POST(makeRequest(`/api/usuarios/${id}/password`, { method: "POST", body: { password: pwd } }), ctx({ id }));
const tryLogin = (username: string, pwd: string) => login(makeRequest("/api/auth/login", { method: "POST", body: { username, password: pwd }, ip: `10.1.${Math.floor(Math.random() * 250)}.1` }));

describe("crear y listar", () => {
  it("crea un usuario que puede iniciar sesión, sin exponer el hash", async () => {
    const res = await createReq({ name: "Laura", username: "Laura", password: "Operadora2026", role: "operador" });
    expect(res.status).toBe(201);
    const dto = await json<UserDTO>(res);
    expect(dto).toMatchObject({ name: "Laura", username: "laura", role: "operador", active: true });
    expect(Object.keys(dto).sort()).toEqual(["active", "createdAt", "id", "name", "role", "username"]);
    const stored = await User.findOne({ username: "laura" }).select("+passwordHash").lean();
    expect(stored!.passwordHash).toMatch(/^\$2[aby]\$12\$/);
    expect((await tryLogin("laura", "Operadora2026")).status).toBe(200);
  });

  it("usuario duplicado (sin distinguir mayúsculas) → 409 con error en el campo", async () => {
    await createReq({ name: "Laura", username: "laura", password: "Operadora2026", role: "operador" });
    const dup = await createReq({ name: "Otra", username: " LAURA ", password: "Operadora2026", role: "admin" });
    expect(dup.status).toBe(409);
    expect(await json(dup)).toEqual({ error: "Ese usuario ya existe", fieldErrors: { username: "Ese usuario ya existe. Elige otro." } });
    expect(await User.countDocuments({ username: "laura" })).toBe(1);
  });

  it("valida contraseña, rol y nombre", async () => {
    const res = await createReq({ name: "", username: "x", password: "corta", role: "root" });
    expect(res.status).toBe(400);
    expect(Object.keys((await json<{ fieldErrors: object }>(res)).fieldErrors).sort()).toEqual(["name", "password", "role", "username"]);
  });

  it("lista activos primero y por nombre, sin hashes", async () => {
    await createUser({ username: "zeta", name: "Zeta" });
    await createUser({ username: "beta", name: "Beta", active: false });
    await createUser({ username: "alfa", name: "Alfa" });
    const res = await usuarios.GET();
    const { items } = await json<{ items: UserDTO[] }>(res);
    expect(items.map((u) => u.name)).toEqual(["Admin", "Alfa", "Zeta", "Beta"]);
    expect(JSON.stringify(items)).not.toMatch(/passwordHash|tokenVersion/);
  });
});

describe("desactivar, reactivar y cambiar rol", () => {
  it("desactivar impide el login y corta la sesión abierta; reactivar lo permite de nuevo", async () => {
    const laura = await createUser({ username: "laura" });
    const lauraCookie = await loginAs(laura);
    await loginAs(admin);

    const off = await patch(String(laura._id), { active: false });
    expect(off.status).toBe(200);
    expect((await json<UserDTO>(off)).active).toBe(false);
    expect((await tryLogin("laura", PASSWORD)).status).toBe(401);

    cookieStore.set("optica_session", lauraCookie);
    expect((await me()).status).toBe(401);

    await loginAs(admin);
    expect((await patch(String(laura._id), { active: true })).status).toBe(200);
    expect((await tryLogin("laura", PASSWORD)).status).toBe(200);
    // La sesión vieja sigue inválida: se reactivó, pero la cookie anterior no revive.
    cookieStore.set("optica_session", lauraCookie);
    expect((await me()).status).toBe(401);
  });

  it("cambiar el rol invalida la sesión previa (obliga a entrar de nuevo con el rol nuevo)", async () => {
    const laura = await createUser({ username: "laura" });
    const old = await loginAs(laura);
    await loginAs(admin);
    expect((await patch(String(laura._id), { role: "admin" })).status).toBe(200);
    cookieStore.set("optica_session", old);
    expect((await me()).status).toBe(401);
  });

  it("renombrar no invalida sesiones", async () => {
    const laura = await createUser({ username: "laura" });
    const old = await loginAs(laura);
    await loginAs(admin);
    expect((await patch(String(laura._id), { name: "Laura R." })).status).toBe(200);
    cookieStore.set("optica_session", old);
    expect((await me()).status).toBe(200);
  });

  it("no puede desactivarse ni quitarse el rol a sí mismo", async () => {
    for (const body of [{ active: false }, { role: "operador" }]) {
      const res = await patch(String(admin._id), body);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe("No puedes desactivarte ni quitarte el rol de administrador a ti mismo.");
    }
    expect((await User.findById(admin._id).lean())!).toMatchObject({ role: "admin", active: true });
  });

  it.each([1, 2, 3, 4, 5])("dos admins desactivándose mutuamente en paralelo nunca dejan el sistema sin administrador (corrida %i)", async () => {
    const other = await createUser({ username: "admin2", role: "admin" });
    const tokenA = await loginAs(admin);
    const tokenB = await loginAs(other);
    const [a, b] = await Promise.all([
      withSession(tokenA, () => patch(String(other._id), { active: false })),
      withSession(tokenB, () => patch(String(admin._id), { active: false })),
    ]);
    const statuses = [a.status, b.status].sort();
    // Secuencial: uno gana (200) y el otro ya no tiene sesión (401) o es el último admin (400). En carrera: ambos se revierten (400).
    expect([["200", "401"], ["200", "400"], ["400", "400"]].map((x) => x.join())).toContain(statuses.map(String).join());
    expect(await User.countDocuments({ role: "admin", active: true })).toBeGreaterThanOrEqual(1);
  });

  it("con dos admins, uno puede desactivar al otro (queda uno activo)", async () => {
    const other = await createUser({ username: "admin2", role: "admin" });
    expect((await patch(String(other._id), { active: false })).status).toBe(200);
    expect(await User.countDocuments({ role: "admin", active: true })).toBe(1);
  });

  it("404 y 400 para id o cuerpo inválidos", async () => {
    expect((await patch("6650f0f0f0f0f0f0f0f0f0f0", { active: false })).status).toBe(404);
    expect((await patch("x", { active: false })).status).toBe(404);
    expect((await patch(String(admin._id), {})).status).toBe(400);
    expect((await patch(String(admin._id), { role: "root" })).status).toBe(400);
  });
});

describe("restablecer contraseña", () => {
  it("la nueva funciona, la anterior no y las sesiones abiertas se cierran", async () => {
    const laura = await createUser({ username: "laura" });
    const old = await loginAs(laura);
    await loginAs(admin);
    const res = await reset(String(laura._id), "Cambiada2026");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect((await tryLogin("laura", PASSWORD)).status).toBe(401);
    expect((await tryLogin("laura", "Cambiada2026")).status).toBe(200);
    cookieStore.set("optica_session", old);
    expect((await me()).status).toBe(401);
  });

  it("aplica la política de contraseñas y 404 si no existe", async () => {
    const laura = await createUser({ username: "laura" });
    const weak = await reset(String(laura._id), "123");
    expect(weak.status).toBe(400);
    expect((await json<{ fieldErrors: Record<string, string> }>(weak)).fieldErrors.password).toBe("Mínimo 8 caracteres");
    expect((await reset("6650f0f0f0f0f0f0f0f0f0f0", "Valida2026")).status).toBe(404);
  });

  it("contraseñas que sólo difieren después del byte 72 no son aceptadas", async () => {
    const laura = await createUser({ username: "laura" });
    const long = `A1${"x".repeat(80)}`;
    expect((await reset(String(laura._id), long)).status).toBe(400);
  });
});
