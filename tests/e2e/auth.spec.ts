import { brandConfig } from "@/brand.config";
import { BASE_URL, USERS } from "./support/data";
import { db, expect, loginUI, test } from "./support/fixtures";

test.describe("inicio y cierre de sesión", () => {
  test.afterEach(async () => {
    await (await db()).collection("loginattempts").deleteMany({});
  });

  test("sin sesión se pide login con la marca, y al entrar vuelve a la página pedida", async ({ page, consoleErrors }) => {
    await page.goto("/recetas/nueva");
    await expect(page).toHaveURL(`${BASE_URL}/login?next=%2Frecetas%2Fnueva`);
    await expect(page).toHaveTitle(`Iniciar sesión | ${brandConfig.name}`);
    await expect(page.getByText(brandConfig.name, { exact: true })).toBeVisible();
    await expect(page.getByText(`${brandConfig.professional.title} ${brandConfig.professional.name}`)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();

    await page.getByLabel("Usuario").fill(USERS.admin.username);
    await page.getByLabel("Contraseña").fill(USERS.admin.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(`${BASE_URL}/recetas/nueva`);
    await expect(page.getByRole("heading", { name: "Nueva receta" })).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test("campos vacíos se validan en el navegador sin llamar al servidor", async ({ page }) => {
    let calls = 0;
    page.on("request", (r) => {
      if (r.url().endsWith("/api/auth/login")) calls++;
    });
    await page.goto("/login");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("Escribe tu usuario")).toBeVisible();
    await expect(page.getByText("Escribe tu contraseña")).toBeVisible();
    await expect(page.getByLabel("Usuario")).toHaveAttribute("aria-invalid", "true");
    expect(calls).toBe(0);
  });

  test("contraseña incorrecta muestra un error y no da acceso", async ({ page }) => {
    await loginUI(page, USERS.admin.username, "NoEsLaClave1");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Usuario o contraseña incorrectos");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/recetas");
    await expect(page).toHaveURL(/\/login\?next=/);
  });

  test("un usuario desactivado no puede entrar", async ({ page }) => {
    await loginUI(page, USERS.inactivo.username, USERS.inactivo.password);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Tu usuario está desactivado. Habla con el administrador.");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("5 intentos fallidos bloquean el acceso aunque luego la contraseña sea correcta", async ({ page }) => {
    await page.goto("/login");
    for (let i = 1; i <= 5; i++) {
      await page.getByLabel("Usuario").fill(USERS.operador.username);
      await page.getByLabel("Contraseña").fill(`Mala${i}xxxx`);
      const response = page.waitForResponse("**/api/auth/login");
      await page.getByRole("button", { name: "Entrar" }).click();
      expect((await response).status()).toBe(401);
    }
    await page.getByLabel("Contraseña").fill(USERS.operador.password);
    const blocked = page.waitForResponse("**/api/auth/login");
    await page.getByRole("button", { name: "Entrar" }).click();
    expect((await blocked).status()).toBe(429);
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Demasiados intentos. Espera 15 min e inténtalo de nuevo.");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("?next nunca redirige a otro dominio", async ({ browser }) => {
    for (const next of ["/\\evil.example", "//evil.example", "https://evil.example/x", "/login"]) {
      const ctx = await browser.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { "x-forwarded-for": `10.77.0.${next.length}` } });
      const page = await ctx.newPage();
      await loginUI(page, USERS.operador.username, USERS.operador.password, next);
      await expect(page).toHaveURL(`${BASE_URL}/recetas`);
      await ctx.close();
    }
  });

  test("la cookie de sesión es httpOnly, Secure y SameSite=Lax; Salir la elimina", async ({ page }) => {
    const context = page.context();
    await loginUI(page, USERS.operador.username, USERS.operador.password);
    await expect(page).toHaveURL(`${BASE_URL}/recetas`);
    const cookie = (await context.cookies()).find((c) => c.name === "optica_session")!;
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
    expect(await page.evaluate(() => document.cookie)).not.toContain("optica_session");

    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect((await context.cookies()).find((c) => c.name === "optica_session")).toBeUndefined();
    await page.goto("/recetas");
    await expect(page).toHaveURL(/\/login\?next=%2Frecetas/);
  });

  test("con sesión, /login lleva al historial", async ({ operadorPage }) => {
    await operadorPage.goto("/login");
    await expect(operadorPage).toHaveURL(`${BASE_URL}/recetas`);
  });
});
