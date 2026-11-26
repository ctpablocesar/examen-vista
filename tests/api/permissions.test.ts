import { describe, expect, it } from "vitest";
import * as recetas from "@/app/api/recetas/route";
import * as receta from "@/app/api/recetas/[id]/route";
import * as settings from "@/app/api/settings/route";
import * as settingsLogo from "@/app/api/settings/logo/route";
import * as settingsReset from "@/app/api/settings/reset/route";
import * as usuarios from "@/app/api/usuarios/route";
import * as usuario from "@/app/api/usuarios/[id]/route";
import * as usuarioPassword from "@/app/api/usuarios/[id]/password/route";
import { requirePageUser } from "@/lib/auth/session";
import { defaultSettingsDoc } from "@/lib/settings-defaults";
import { User } from "@/models/User";
import { createUser, insertReceta, loginAs, recetaPayload, seedSettings } from "../helpers/fixtures";
import { makePng } from "../helpers/images";
import { ctx, makeRequest } from "../helpers/request";

type Who = "anonimo" | "operador" | "admin";

const settingsBody = () => {
  const d = defaultSettingsDoc();
  return {
    brand: { name: d.brand.name, tagline: "", wordmarkFont: d.brand.wordmarkFont, useWordmark: false },
    colors: d.colors,
    professional: d.professional,
    micasOptions: d.micasOptions,
    printFooter: "",
    printMode: "color",
  };
};

/**
 * Matriz completa método × endpoint × rol con el código EXACTO esperado.
 * Cada caso prepara sus propios datos para que el 200/201 del admin sea real.
 */
const cases: {
  name: string;
  expected: Record<Who, number>;
  run: (ids: { recetaId: string; targetId: string }) => Promise<Response>;
}[] = [
  { name: "GET /api/recetas", expected: { anonimo: 401, operador: 200, admin: 200 }, run: () => recetas.GET(makeRequest("/api/recetas")) },
  {
    name: "POST /api/recetas",
    expected: { anonimo: 401, operador: 201, admin: 201 },
    run: () => recetas.POST(makeRequest("/api/recetas", { method: "POST", body: recetaPayload() })),
  },
  {
    name: "GET /api/recetas/[id]",
    expected: { anonimo: 401, operador: 200, admin: 200 },
    run: ({ recetaId }) => receta.GET(makeRequest(`/api/recetas/${recetaId}`), ctx({ id: recetaId })),
  },
  {
    name: "PUT /api/recetas/[id]",
    expected: { anonimo: 401, operador: 403, admin: 200 },
    run: ({ recetaId }) => receta.PUT(makeRequest(`/api/recetas/${recetaId}`, { method: "PUT", body: recetaPayload({ nombre: "Editada" }) }), ctx({ id: recetaId })),
  },
  {
    name: "DELETE /api/recetas/[id]",
    expected: { anonimo: 401, operador: 403, admin: 200 },
    run: ({ recetaId }) => receta.DELETE(makeRequest(`/api/recetas/${recetaId}`, { method: "DELETE" }), ctx({ id: recetaId })),
  },
  { name: "GET /api/usuarios", expected: { anonimo: 401, operador: 403, admin: 200 }, run: () => usuarios.GET() },
  {
    name: "POST /api/usuarios",
    expected: { anonimo: 401, operador: 403, admin: 201 },
    run: () => usuarios.POST(makeRequest("/api/usuarios", { method: "POST", body: { name: "Nuevo", username: "nuevo", password: "Segura123", role: "operador" } })),
  },
  {
    name: "PATCH /api/usuarios/[id]",
    expected: { anonimo: 401, operador: 403, admin: 200 },
    run: ({ targetId }) => usuario.PATCH(makeRequest(`/api/usuarios/${targetId}`, { method: "PATCH", body: { name: "Renombrado" } }), ctx({ id: targetId })),
  },
  {
    name: "POST /api/usuarios/[id]/password",
    expected: { anonimo: 401, operador: 403, admin: 200 },
    run: ({ targetId }) =>
      usuarioPassword.POST(makeRequest(`/api/usuarios/${targetId}/password`, { method: "POST", body: { password: "Nueva2026x" } }), ctx({ id: targetId })),
  },
  { name: "GET /api/settings (pública)", expected: { anonimo: 200, operador: 200, admin: 200 }, run: () => settings.GET() },
  {
    name: "PUT /api/settings",
    expected: { anonimo: 401, operador: 403, admin: 200 },
    run: () => settings.PUT(makeRequest("/api/settings", { method: "PUT", body: settingsBody() })),
  },
  { name: "POST /api/settings/reset", expected: { anonimo: 401, operador: 403, admin: 200 }, run: () => settingsReset.POST() },
  {
    name: "POST /api/settings/logo",
    expected: { anonimo: 401, operador: 403, admin: 200 },
    run: () => {
      const form = new FormData();
      form.append("file", new File([new Uint8Array(makePng())], "logo.png", { type: "image/png" }));
      return settingsLogo.POST(makeRequest("/api/settings/logo", { method: "POST", rawBody: form }));
    },
  },
  { name: "DELETE /api/settings/logo", expected: { anonimo: 401, operador: 403, admin: 200 }, run: () => settingsLogo.DELETE() },
];

async function setup(who: Who) {
  await seedSettings();
  const admin = await createUser({ username: "admin", role: "admin" });
  const operador = await createUser({ username: "operador", role: "operador" });
  const target = await createUser({ username: "objetivo", role: "operador" });
  const r = await insertReceta(admin._id);
  if (who === "admin") await loginAs(admin);
  if (who === "operador") await loginAs(operador);
  return { recetaId: String(r._id), targetId: String(target._id) };
}

describe("matriz de permisos de la API", () => {
  for (const c of cases) {
    for (const who of ["anonimo", "operador", "admin"] as const) {
      it(`${c.name} como ${who} → ${c.expected[who]}`, async () => {
        const ids = await setup(who);
        const res = await c.run(ids);
        expect(res.status).toBe(c.expected[who]);
        if (res.status === 401) expect((await res.json()).error).toBe("Tu sesión expiró. Inicia sesión de nuevo.");
        if (res.status === 403) expect((await res.json()).error).toBe("Tu usuario no tiene permiso para esta acción.");
      });
    }
  }

  it("un operador rechazado no modifica nada en la base", async () => {
    const { recetaId, targetId } = await setup("operador");
    await receta.PUT(makeRequest(`/api/recetas/${recetaId}`, { method: "PUT", body: recetaPayload({ nombre: "Hack" }) }), ctx({ id: recetaId }));
    await receta.DELETE(makeRequest(`/api/recetas/${recetaId}`, { method: "DELETE" }), ctx({ id: recetaId }));
    await usuario.PATCH(makeRequest(`/api/usuarios/${targetId}`, { method: "PATCH", body: { role: "admin" } }), ctx({ id: targetId }));
    const check = await receta.GET(makeRequest(`/api/recetas/${recetaId}`), ctx({ id: recetaId }));
    expect((await check.json()).nombre).toBe("Juan Pérez Rodríguez");
    expect((await User.findById(targetId).lean())!.role).toBe("operador");
  });

  it("el rol se toma de la base, no del JWT: un admin degradado pierde acceso aunque su JWT diga admin", async () => {
    await seedSettings();
    const admin = await createUser({ username: "jefe", role: "admin" });
    await createUser({ username: "otro-admin", role: "admin" });
    // Se degrada directamente en la base sin cambiar tokenVersion: el JWT sigue diciendo "admin".
    await loginAs(admin);
    await User.updateOne({ _id: admin._id }, { $set: { role: "operador" } });
    expect((await usuarios.GET()).status).toBe(403);
  });
});

describe("páginas protegidas (requirePageUser)", () => {
  const redirectOf = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      return null;
    } catch (e) {
      const digest = (e as { digest?: string }).digest ?? "";
      expect(digest.startsWith("NEXT_REDIRECT")).toBe(true);
      return digest.split(";")[2];
    }
  };

  it("sin sesión redirige a /login", async () => {
    expect(await redirectOf(() => requirePageUser())).toBe("/login");
  });

  it("operador en /usuarios o /configuracion redirige a /recetas", async () => {
    await loginAs(await createUser({ role: "operador" }));
    expect(await redirectOf(() => requirePageUser("usuarios:manage"))).toBe("/recetas");
    expect(await redirectOf(() => requirePageUser("settings:manage"))).toBe("/recetas");
    expect(await redirectOf(() => requirePageUser("receta:print"))).toBeNull();
  });

  it("admin pasa todas las páginas", async () => {
    const admin = await createUser({ role: "admin" });
    await loginAs(admin);
    for (const p of ["usuarios:manage", "settings:manage", "receta:read", "receta:print"] as const) {
      expect(await redirectOf(() => requirePageUser(p))).toBeNull();
    }
  });
});
