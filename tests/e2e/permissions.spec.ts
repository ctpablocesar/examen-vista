import { RECETA, RECETA_ID } from "./support/data";
import { BASE_URL } from "./support/data";
import { db, expect, loginUI, test, uniqueIp } from "./support/fixtures";

const recetaBody = { ...RECETA };

test.describe("operador", () => {
  test("sólo ve Historial y Nueva receta en la navegación", async ({ operadorPage }) => {
    await operadorPage.goto("/recetas");
    const nav = operadorPage.getByRole("navigation", { name: "Principal" });
    await expect(nav.getByRole("link")).toHaveText(["Historial"]);
    await expect(operadorPage.getByRole("link", { name: "Nueva receta" })).toBeVisible();
  });

  test("/usuarios y /configuracion lo regresan al historial", async ({ operadorPage }) => {
    for (const path of ["/usuarios", "/configuracion"]) {
      await operadorPage.goto(path);
      await expect(operadorPage).toHaveURL(`${BASE_URL}/recetas`);
      await expect(operadorPage.getByRole("heading", { name: "Historial de recetas", level: 1 })).toBeVisible();
    }
  });

  test("en el detalle puede imprimir pero no editar ni eliminar", async ({ operadorPage }) => {
    await operadorPage.goto(`/recetas/${RECETA_ID}`);
    await expect(operadorPage.getByRole("heading", { name: RECETA.nombre, level: 1 })).toBeVisible();
    await expect(operadorPage.getByRole("link", { name: "Imprimir" })).toBeVisible();
    await expect(operadorPage.getByRole("button", { name: "Editar" })).toHaveCount(0);
    await expect(operadorPage.getByRole("button", { name: "Eliminar" })).toHaveCount(0);
  });

  test("la API rechaza con 403 lo que no le corresponde, aunque llame directo", async ({ operadorApi }) => {
    const checks: [string, () => Promise<{ status(): number }>, number][] = [
      ["GET receta", () => operadorApi.get(`/api/recetas/${RECETA_ID}`), 200],
      ["PUT receta", () => operadorApi.put(`/api/recetas/${RECETA_ID}`, { data: { ...recetaBody, nombre: "Hack" } }), 403],
      ["DELETE receta", () => operadorApi.delete(`/api/recetas/${RECETA_ID}`), 403],
      ["GET usuarios", () => operadorApi.get("/api/usuarios"), 403],
      ["POST usuarios", () => operadorApi.post("/api/usuarios", { data: { name: "X", username: "xxx", password: "Segura123", role: "admin" } }), 403],
      ["PUT settings", () => operadorApi.put("/api/settings", { data: {} }), 403],
      ["POST settings/reset", () => operadorApi.post("/api/settings/reset"), 403],
      ["DELETE settings/logo", () => operadorApi.delete("/api/settings/logo"), 403],
    ];
    for (const [name, call, status] of checks) {
      expect(`${name} → ${(await call()).status()}`).toBe(`${name} → ${status}`);
    }
    const r = await (await db()).collection("recetas").findOne({ nombre: RECETA.nombre });
    expect(r).not.toBeNull();
  });

  test("puede crear recetas", async ({ operadorApi }) => {
    const res = await operadorApi.post("/api/recetas", { data: { ...recetaBody, nombre: "Creada Por Operador" } });
    expect(res.status()).toBe(201);
    await (await db()).collection("recetas").deleteOne({ nombre: "Creada Por Operador" });
  });
});

test.describe("administrador", () => {
  test("ve y usa todo: usuarios, configuración, editar y eliminar", async ({ adminPage, adminApi }) => {
    await adminPage.goto("/recetas");
    await expect(adminPage.getByRole("navigation", { name: "Principal" }).getByRole("link")).toHaveText(["Historial", "Usuarios", "Configuración"]);
    await adminPage.goto("/usuarios");
    await expect(adminPage.getByRole("heading", { name: "Usuarios", level: 1 })).toBeVisible();
    await adminPage.goto("/configuracion");
    await expect(adminPage.getByRole("heading", { name: "Configuración de la óptica" })).toBeVisible();
    await adminPage.goto(`/recetas/${RECETA_ID}`);
    await expect(adminPage.getByRole("button", { name: "Editar" })).toBeVisible();
    await expect(adminPage.getByRole("button", { name: "Eliminar" })).toBeVisible();
    expect((await adminApi.get("/api/usuarios")).status()).toBe(200);
  });

  test("eliminar una receta pide confirmación y la borra", async ({ adminPage, adminApi }) => {
    const created = await (await adminApi.post("/api/recetas", { data: { ...recetaBody, nombre: "Para Borrar" } })).json();
    await adminPage.goto(`/recetas/${created.id}`);
    await adminPage.getByRole("button", { name: "Eliminar" }).click();
    const dialog = adminPage.getByRole("dialog", { name: "¿Eliminar esta receta?" });
    await expect(dialog.getByRole("button", { name: "Conservar" })).toBeFocused();
    await dialog.getByRole("button", { name: "Eliminar receta" }).click();
    await expect(adminPage).toHaveURL(`${BASE_URL}/recetas`);
    expect((await adminApi.get(`/api/recetas/${created.id}`)).status()).toBe(404);
  });
});

test.describe("sin sesión", () => {
  test("API 401 y páginas al login", async ({ playwright, page }) => {
    const anon = await playwright.request.newContext({ baseURL: BASE_URL });
    for (const [method, url] of [
      ["get", "/api/recetas"],
      ["get", `/api/recetas/${RECETA_ID}`],
      ["delete", `/api/recetas/${RECETA_ID}`],
      ["get", "/api/usuarios"],
      ["put", "/api/settings"],
      ["get", "/api/auth/me"],
    ] as const) {
      expect(`${method} ${url} ${(await anon[method](url)).status()}`).toBe(`${method} ${url} 401`);
    }
    expect((await anon.get("/api/settings")).status()).toBe(200);
    await anon.dispose();
    for (const path of ["/recetas", `/recetas/${RECETA_ID}`, `/recetas/${RECETA_ID}/imprimir`, "/usuarios", "/configuracion"]) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
    }
  });
});

test.describe("cambio de rol o desactivación con la sesión abierta", () => {
  test("un admin degradado pierde acceso de inmediato y debe volver a entrar", async ({ browser, adminApi }) => {
    const username = `temp.admin.${Date.now()}`;
    const created = await adminApi.post("/api/usuarios", { data: { name: "Admin Temporal", username, password: "Temporal2026", role: "admin" } });
    expect(created.status()).toBe(201);
    const { id } = await created.json();

    const ctx = await browser.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { "x-forwarded-for": uniqueIp() } });
    const page = await ctx.newPage();
    await loginUI(page, username, "Temporal2026");
    await expect(page).toHaveURL(`${BASE_URL}/recetas`);
    await page.goto("/usuarios");
    await expect(page.getByRole("heading", { name: "Usuarios", level: 1 })).toBeVisible();

    expect((await adminApi.patch(`/api/usuarios/${id}`, { data: { role: "operador" } })).status()).toBe(200);
    await page.goto("/usuarios");
    await expect(page).toHaveURL(/\/login\?expirada=1/);
    await expect(page.getByText("Tu sesión terminó (cambió tu usuario o tu contraseña). Inicia sesión de nuevo.")).toBeVisible();
    expect((await page.request.get("/api/recetas")).status()).toBe(401);

    await loginUI(page, username, "Temporal2026");
    await expect(page).toHaveURL(`${BASE_URL}/recetas`);
    await page.goto("/usuarios");
    await expect(page).toHaveURL(`${BASE_URL}/recetas`);
    await expect(page.getByRole("navigation", { name: "Principal" }).getByRole("link")).toHaveText(["Historial"]);
    await ctx.close();
  });

  test("un usuario desactivado pierde la sesión abierta", async ({ browser, adminApi }) => {
    const username = `temp.op.${Date.now()}`;
    const { id } = await (await adminApi.post("/api/usuarios", { data: { name: "Op Temporal", username, password: "Temporal2026", role: "operador" } })).json();
    const ctx = await browser.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { "x-forwarded-for": uniqueIp() } });
    const page = await ctx.newPage();
    await loginUI(page, username, "Temporal2026");
    await expect(page).toHaveURL(`${BASE_URL}/recetas`);
    await adminApi.patch(`/api/usuarios/${id}`, { data: { active: false } });
    await page.goto(`/recetas/${RECETA_ID}`);
    await expect(page).toHaveURL(/\/login\?expirada=1/);
    await expect(page.getByLabel("Usuario")).toBeVisible();
    await ctx.close();
  });

  test("si la sesión se revoca mientras usa la app, la siguiente llamada lo lleva al login", async ({ browser, adminApi }) => {
    const username = `temp.op2.${Date.now()}`;
    const { id } = await (await adminApi.post("/api/usuarios", { data: { name: "Op Temporal 2", username, password: "Temporal2026", role: "operador" } })).json();
    const ctx = await browser.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { "x-forwarded-for": uniqueIp() } });
    const page = await ctx.newPage();
    await loginUI(page, username, "Temporal2026");
    await expect(page.getByRole("link", { name: /Ver receta de/ }).first()).toBeVisible();
    await adminApi.post(`/api/usuarios/${id}/password`, { data: { password: "OtraClave2026" } });
    // La búsqueda dispara una petición a la API, que ahora responde 401.
    await page.getByLabel("Buscar por nombre o teléfono").fill("Juan");
    await expect(page).toHaveURL(/\/login\?expirada=1&next=/);
    await ctx.close();
  });
});
