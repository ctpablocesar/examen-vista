import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { SESSION_COOKIE, signSession } from "@/lib/auth/jwt";
import { config, proxy } from "@/proxy";

const token = (role: "admin" | "operador") => signSession({ sub: "6650f0f0f0f0f0f0f0f0f0f0", name: "X", username: "x", role, tv: 0 });

async function run(path: string, { role, method = "GET" }: { role?: "admin" | "operador"; method?: string } = {}) {
  const headers = new Headers();
  if (role) headers.set("cookie", `${SESSION_COOKIE}=${await token(role)}`);
  return proxy(new NextRequest(new URL(path, "http://localhost:3000"), { method, headers }));
}

const location = (res: Response) => {
  const l = res.headers.get("location");
  return l ? new URL(l).pathname + new URL(l).search : null;
};
const passes = (res: Response) => res.headers.get("x-middleware-next") === "1";

describe("proxy.ts (primera capa de permisos)", () => {
  it.each(["/recetas", "/recetas/nueva", "/recetas/abc", "/recetas/abc/imprimir", "/usuarios", "/configuracion"])(
    "sin sesión, %s redirige a /login conservando el destino",
    async (path) => {
      const res = await run(path);
      expect(res.status).toBe(307);
      expect(location(res)).toBe(`/login?next=${encodeURIComponent(path)}`);
    },
  );

  it("la raíz sin sesión va a /login sin ?next", async () => {
    expect(location(await run("/"))).toBe("/login");
  });

  it.each(["/usuarios", "/usuarios/x", "/configuracion"])("operador en %s → /recetas", async (path) => {
    const res = await run(path, { role: "operador" });
    expect(res.status).toBe(307);
    expect(location(res)).toBe("/recetas");
  });

  it.each(["/recetas", "/recetas/nueva", "/recetas/abc", "/recetas/abc/imprimir"])("operador pasa a %s", async (path) => {
    expect(passes(await run(path, { role: "operador" }))).toBe(true);
  });

  it.each(["/usuarios", "/configuracion", "/recetas/nueva"])("admin pasa a %s", async (path) => {
    expect(passes(await run(path, { role: "admin" }))).toBe(true);
  });

  it("con sesión, /login redirige a /recetas", async () => {
    expect(location(await run("/login", { role: "operador" }))).toBe("/recetas");
    expect(passes(await run("/login"))).toBe(true);
  });

  it("una cookie inválida cuenta como sin sesión", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/recetas", { headers: { cookie: `${SESSION_COOKIE}=xxx` } }));
    expect(location(res)).toBe("/login?next=%2Frecetas");
  });

  describe("API", () => {
    it.each([
      ["/api/recetas", "GET"],
      ["/api/recetas/x", "DELETE"],
      ["/api/usuarios", "GET"],
      ["/api/auth/me", "GET"],
      ["/api/settings", "PUT"],
      ["/api/settings/logo", "POST"],
      ["/api/settings/reset", "POST"],
    ])("anónimo en %s %s → 401 JSON", async (path, method) => {
      const res = await run(path, { method });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Tu sesión expiró. Inicia sesión de nuevo." });
    });

    it.each([
      ["/api/auth/login", "POST"],
      ["/api/settings", "GET"],
      ["/api/brand/logo", "GET"],
      ["/api/brand/icon", "GET"],
    ])("público: %s %s pasa sin sesión", async (path, method) => {
      expect(passes(await run(path, { method }))).toBe(true);
    });

    it("operador en /api/usuarios → 403 ya en el proxy", async () => {
      const res = await run("/api/usuarios/abc/password", { role: "operador", method: "POST" });
      expect(res.status).toBe(403);
    });

    it("el proxy deja pasar al operador a endpoints de admin que se protegen en el handler", async () => {
      expect(passes(await run("/api/settings", { role: "operador", method: "PUT" }))).toBe(true);
      expect(passes(await run("/api/recetas/x", { role: "operador", method: "DELETE" }))).toBe(true);
    });
  });

  it("el matcher excluye estáticos de Next", () => {
    const re = new RegExp(`^${config.matcher[0]}$`);
    expect(re.test("/_next/static/chunk.js")).toBe(false);
    expect(re.test("/_next/image")).toBe(false);
    expect(re.test("/recetas")).toBe(true);
    expect(re.test("/api/recetas")).toBe(true);
  });
});
