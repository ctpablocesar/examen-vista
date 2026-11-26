import { describe, expect, it } from "vitest";
import { POST as login } from "@/app/api/auth/login/route";
import { POST as logout } from "@/app/api/auth/logout/route";
import { GET as me } from "@/app/api/auth/me/route";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/jwt";
import { LoginAttempt } from "@/models/LoginAttempt";
import { User } from "@/models/User";
import { createUser, loginAs, PASSWORD } from "../helpers/fixtures";
import { cookieStore, json, makeRequest } from "../helpers/request";

const attempt = (username: string, password: string, ip = "10.0.0.1") =>
  login(makeRequest("/api/auth/login", { method: "POST", body: { username, password }, ip }));

describe("POST /api/auth/login", () => {
  it("con credenciales correctas emite una cookie de sesión segura y válida", async () => {
    const user = await createUser({ username: "ana", role: "admin" });
    const res = await attempt("ANA", PASSWORD);
    expect(res.status).toBe(200);
    const body = await json<{ user: Record<string, unknown> }>(res);
    expect(body.user).toEqual({ id: String(user._id), name: user.name, username: "ana", role: "admin" });
    expect(JSON.stringify(body)).not.toContain("passwordHash");

    const cookie = res.cookies.get(SESSION_COOKIE)!;
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 8 * 3600 });
    const setCookie = res.headers.get("set-cookie")!;
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=lax/i);
    expect(await verifySession(cookie.value)).toMatchObject({ sub: String(user._id), role: "admin", tv: 0 });
  });

  it("la cookie es Secure en producción", async () => {
    const env = process.env as Record<string, string | undefined>;
    const prev = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      await createUser({ username: "ana" });
      const res = await attempt("ana", PASSWORD);
      expect(res.headers.get("set-cookie")).toMatch(/;\s*Secure/i);
    } finally {
      env.NODE_ENV = prev;
    }
  });

  it("contraseña incorrecta y usuario inexistente dan el mismo 401 genérico, sin cookie", async () => {
    await createUser({ username: "ana" });
    const wrong = await attempt("ana", "Otra2026x");
    const missing = await attempt("nadie", PASSWORD);
    for (const res of [wrong, missing]) {
      expect(res.status).toBe(401);
      expect(await json(res)).toEqual({ error: "Usuario o contraseña incorrectos" });
      expect(res.cookies.get(SESSION_COOKIE)).toBeUndefined();
    }
  });

  it("un usuario desactivado no entra aunque la contraseña sea correcta", async () => {
    await createUser({ username: "ana", active: false });
    const res = await attempt("ana", PASSWORD);
    expect(res.status).toBe(401);
    expect((await json(res)).error).toBe("Tu usuario está desactivado. Habla con el administrador.");
    expect(res.cookies.get(SESSION_COOKIE)).toBeUndefined();
  });

  it("datos mal formados → 400 con errores por campo", async () => {
    const res = await login(makeRequest("/api/auth/login", { method: "POST", body: { username: "", password: "" } }));
    expect(res.status).toBe(400);
    expect((await json<{ fieldErrors: Record<string, string> }>(res)).fieldErrors).toEqual({
      username: "Escribe tu usuario",
      password: "Escribe tu contraseña",
    });
    const raw = await login(makeRequest("/api/auth/login", { method: "POST", rawBody: "{no-json", headers: { "content-type": "application/json" } }));
    expect(raw.status).toBe(400);
  });

  it("inyección NoSQL en el usuario se rechaza por validación", async () => {
    await createUser({ username: "ana" });
    const res = await login(makeRequest("/api/auth/login", { method: "POST", body: { username: { $ne: "" }, password: PASSWORD } }));
    expect(res.status).toBe(400);
  });
});

describe("límite de intentos de login", () => {
  it("5 fallos por usuario+IP bloquean con 429 y Retry-After, incluso con la contraseña correcta", async () => {
    await createUser({ username: "ana" });
    for (let i = 0; i < 5; i++) expect((await attempt("ana", "Mala12345")).status).toBe(401);
    const blocked = await attempt("ana", PASSWORD);
    expect(blocked.status).toBe(429);
    const retry = Number(blocked.headers.get("retry-after"));
    expect(retry).toBeGreaterThan(800);
    expect(retry).toBeLessThanOrEqual(900);
    expect((await json(blocked)).error).toBe("Demasiados intentos. Espera 15 min e inténtalo de nuevo.");
    expect(blocked.cookies.get(SESSION_COOKIE)).toBeUndefined();
  });

  it("el bloqueo es por usuario+IP: otra IP u otro usuario siguen entrando", async () => {
    await createUser({ username: "ana" });
    await createUser({ username: "beto" });
    for (let i = 0; i < 5; i++) await attempt("ana", "Mala12345", "10.0.0.1");
    expect((await attempt("ana", PASSWORD, "10.0.0.2")).status).toBe(200);
    expect((await attempt("beto", PASSWORD, "10.0.0.1")).status).toBe(200);
  });

  it("30 fallos desde una IP bloquean a cualquier usuario desde esa IP", async () => {
    await createUser({ username: "ana" });
    for (let i = 0; i < 30; i++) expect((await attempt(`fake${i % 7}`, "Mala12345", "10.9.9.9")).status).toBe(401);
    expect((await attempt("ana", PASSWORD, "10.9.9.9")).status).toBe(429);
    expect((await attempt("ana", PASSWORD, "10.9.9.10")).status).toBe(200);
  });

  it("20 fallos contra un usuario rotando IPs (x-forwarded-for falsificado) bloquean a ese usuario", async () => {
    await createUser({ username: "ana" });
    await createUser({ username: "beto" });
    for (let i = 0; i < 20; i++) expect((await attempt("ana", "Mala12345", `172.16.0.${i + 1}`)).status).toBe(401);
    expect((await attempt("ana", PASSWORD, "172.16.1.1")).status).toBe(429);
    expect((await attempt("beto", PASSWORD, "172.16.1.1")).status).toBe(200);
  });

  it("un login correcto limpia los fallos del par usuario+IP", async () => {
    await createUser({ username: "ana" });
    for (let i = 0; i < 4; i++) await attempt("ana", "Mala12345");
    expect((await attempt("ana", PASSWORD)).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await attempt("ana", "Mala12345")).status).toBe(401);
    expect((await attempt("ana", PASSWORD)).status).toBe(200);
  });

  it("la ventana expira: al vencer, se permite de nuevo", async () => {
    await createUser({ username: "ana" });
    for (let i = 0; i < 5; i++) await attempt("ana", "Mala12345");
    expect((await attempt("ana", PASSWORD)).status).toBe(429);
    await LoginAttempt.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await attempt("ana", PASSWORD)).status).toBe(200);
  });

  it("no guarda IPs ni usuarios en claro", async () => {
    await attempt("ana", "Mala12345", "203.0.113.7");
    const docs = await LoginAttempt.find().lean();
    expect(docs).toHaveLength(3);
    for (const d of docs) {
      expect(d.key).toMatch(/^[a-f0-9]{64}$/);
      expect(JSON.stringify(d)).not.toMatch(/203\.0\.113\.7|ana/);
    }
  });
});

describe("sesión: /api/auth/me y logout", () => {
  it("me devuelve el usuario actual sin datos sensibles", async () => {
    const user = await createUser({ username: "ana" });
    await loginAs(user);
    const res = await me();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await json(res)).toEqual({ user: { id: String(user._id), name: user.name, username: "ana", role: "operador" } });
  });

  it("sin cookie, con cookie inválida o de un usuario borrado → 401 (nunca 503)", async () => {
    expect((await me()).status).toBe(401);
    cookieStore.set(SESSION_COOKIE, "basura");
    expect((await me()).status).toBe(401);
    const user = await createUser();
    await loginAs(user);
    await User.deleteOne({ _id: user._id });
    expect((await me()).status).toBe(401);
  });

  it("una sesión previa deja de valer si el usuario se desactiva", async () => {
    const user = await createUser();
    await loginAs(user);
    expect((await me()).status).toBe(200);
    await User.updateOne({ _id: user._id }, { $set: { active: false } });
    expect((await me()).status).toBe(401);
  });

  it("una sesión firmada con versión anterior (tras reset de contraseña) se rechaza", async () => {
    const user = await createUser();
    await loginAs(user);
    await User.updateOne({ _id: user._id }, { $inc: { tokenVersion: 1 } });
    expect((await me()).status).toBe(401);
  });

  it("logout borra la cookie", async () => {
    const res = await logout();
    expect(res.status).toBe(200);
    const cookie = res.cookies.get(SESSION_COOKIE)!;
    expect(cookie.value).toBe("");
    expect(cookie.maxAge).toBe(0);
    expect(cookie.httpOnly).toBe(true);
  });
});

describe("GET /api/auth/expired (sesión revocada)", () => {
  const expired = async (next?: string) => {
    const { GET } = await import("@/app/api/auth/expired/route");
    return GET(makeRequest(`/api/auth/expired${next ? `?next=${encodeURIComponent(next)}` : ""}`));
  };

  it("con sesión revocada borra la cookie y manda al login conservando el destino interno", async () => {
    const user = await createUser();
    await loginAs(user);
    await User.updateOne({ _id: user._id }, { $set: { active: false } });
    const res = await expired("/recetas/abc");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost:3000/login?expirada=1&next=%2Frecetas%2Fabc");
    expect(res.cookies.get(SESSION_COOKIE)).toMatchObject({ value: "", maxAge: 0 });
  });

  it("con sesión válida NO la borra (un enlace externo no puede cerrar sesiones)", async () => {
    await loginAs(await createUser());
    const res = await expired("/recetas/abc");
    expect(res.headers.get("location")).toBe("http://localhost:3000/recetas/abc");
    expect(res.cookies.get(SESSION_COOKIE)).toBeUndefined();
  });

  it("nunca redirige fuera del sitio", async () => {
    for (const next of ["//evil.example", "/\\evil.example", "https://evil.example"]) {
      const res = await expired(next);
      expect(new URL(res.headers.get("location")!).host).toBe("localhost:3000");
    }
  });
});
