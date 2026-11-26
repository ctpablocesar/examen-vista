import type { Page } from "@playwright/test";
import { BASE_URL, USERS } from "./support/data";
import { db, expect, test, uniqueIp } from "./support/fixtures";

const NEW = { name: "Pedro Recepción", username: "pedro.e2e", password: "Recepcion2026" };

/** Intenta iniciar sesión y devuelve si entró (espera la respuesta real del servidor). */
async function canLogin(page: Page, username: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Usuario").fill(username);
  await page.getByLabel("Contraseña").fill(password);
  const response = page.waitForResponse("**/api/auth/login");
  await page.getByRole("button", { name: "Entrar" }).click();
  if ((await response).status() !== 200) return false;
  await page.waitForURL(`${BASE_URL}/recetas`);
  return true;
}

test.describe("gestión de usuarios", () => {
  test.afterAll(async () => {
    const database = await db();
    await database.collection("users").deleteMany({ username: NEW.username });
    await database.collection("loginattempts").deleteMany({});
  });

  test("crear, duplicado, desactivar, reactivar y restablecer contraseña", async ({ adminPage, browser }) => {
    const other = await (await browser.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { "x-forwarded-for": uniqueIp() } })).newPage();

    await adminPage.goto("/usuarios");
    const table = adminPage.getByRole("table");
    await expect(table.getByRole("row").filter({ hasText: USERS.admin.name })).toContainText("(tú)");
    // Uno mismo no se puede desactivar desde la tabla.
    await expect(table.getByRole("row").filter({ hasText: USERS.admin.name }).getByRole("button", { name: "Desactivar" })).toHaveCount(0);

    // Crear
    await adminPage.getByRole("button", { name: "Nuevo usuario" }).click();
    const dialog = adminPage.getByRole("dialog", { name: "Nuevo usuario" });
    await expect(dialog.getByLabel("Nombre completo")).toBeFocused();
    await dialog.getByLabel("Nombre completo").fill(NEW.name);
    await dialog.getByLabel("Usuario o correo").fill(NEW.username.toUpperCase());
    await dialog.getByLabel("Contraseña inicial").fill(NEW.password);
    await dialog.getByRole("button", { name: "Crear usuario" }).click();
    await expect(adminPage.getByText(`Usuario “${NEW.username}” creado.`)).toBeVisible();
    const row = table.getByRole("row").filter({ hasText: NEW.name });
    await expect(row).toContainText(NEW.username);
    await expect(row).toContainText("Operador");
    await expect(row).toContainText("Activo");
    expect(await canLogin(other, NEW.username, NEW.password)).toBe(true);

    // Duplicado
    await adminPage.getByRole("button", { name: "Nuevo usuario" }).click();
    await dialog.getByLabel("Nombre completo").fill("Otro Pedro");
    await dialog.getByLabel("Usuario o correo").fill(NEW.username);
    await dialog.getByLabel("Contraseña inicial").fill("OtraClave2026");
    await dialog.getByRole("button", { name: "Crear usuario" }).click();
    await expect(dialog.getByText("Ese usuario ya existe. Elige otro.")).toBeVisible();
    await dialog.getByRole("button", { name: "Cancelar" }).click();
    expect(await (await db()).collection("users").countDocuments({ username: NEW.username })).toBe(1);

    // Desactivar (con confirmación)
    await row.getByRole("button", { name: "Desactivar" }).click();
    const confirm = adminPage.getByRole("dialog", { name: `¿Desactivar a ${NEW.name}?` });
    await expect(confirm.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await confirm.getByRole("button", { name: "Desactivar" }).click();
    await expect(adminPage.getByText(`${NEW.name} ya no puede entrar al sistema.`)).toBeVisible();
    await expect(row).toContainText("Inactivo");
    expect(await canLogin(other, NEW.username, NEW.password)).toBe(false);
    await expect(other.getByRole("main").getByRole("alert")).toHaveText("Tu usuario está desactivado. Habla con el administrador.");

    // Reactivar
    await row.getByRole("button", { name: "Reactivar" }).click();
    await expect(adminPage.getByText(`${NEW.name} puede volver a entrar.`)).toBeVisible();
    await expect(row).toContainText("Activo");
    expect(await canLogin(other, NEW.username, NEW.password)).toBe(true);

    // Restablecer contraseña
    await row.getByRole("button", { name: "Restablecer contraseña" }).click();
    const reset = adminPage.getByRole("dialog", { name: "Restablecer contraseña" });
    await reset.getByLabel("Nueva contraseña").fill("corta");
    await reset.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(reset.getByText("Mínimo 8 caracteres", { exact: true })).toBeVisible();
    await reset.getByLabel("Nueva contraseña").fill("Renovada2026");
    await reset.getByRole("button", { name: "Guardar contraseña" }).click();
    await expect(adminPage.getByText(`Contraseña de ${NEW.name} actualizada.`)).toBeVisible();
    expect(await canLogin(other, NEW.username, NEW.password)).toBe(false);
    expect(await canLogin(other, NEW.username, "Renovada2026")).toBe(true);
    await other.context().close();
  });

  test("Generar crea una contraseña válida y visible", async ({ adminPage }) => {
    await adminPage.goto("/usuarios");
    await adminPage.getByRole("button", { name: "Nuevo usuario" }).click();
    const dialog = adminPage.getByRole("dialog", { name: "Nuevo usuario" });
    await dialog.getByRole("button", { name: "Generar" }).click();
    const pwd = dialog.getByLabel("Contraseña inicial");
    await expect(pwd).toHaveAttribute("type", "text");
    await expect(pwd).toHaveValue(/^(?=.*\d)(?=.*[A-Za-z])[A-Za-z0-9]{12}$/);
    await adminPage.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});
