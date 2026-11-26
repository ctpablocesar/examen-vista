import type { Page } from "@playwright/test";
import { SAMPLE_THEMES } from "@/brand.config";
import { RECETA_ID } from "./support/data";
import { axe, expect, resetBrand, test } from "./support/fixtures";
import { openPrint } from "./support/pdf";

/** Espera contenido real (no skeletons) antes de escanear. */
async function ready(page: Page) {
  await expect(page.locator(".skeleton")).toHaveCount(0);
}

test.describe("accesibilidad (axe, WCAG 2.2 AA + buenas prácticas): cero violaciones", () => {
  test("login", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByLabel("Usuario")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByText("Escribe tu usuario")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test("historial con datos", async ({ adminPage }) => {
    await adminPage.goto("/recetas");
    await expect(adminPage.getByRole("link", { name: /Ver receta de/ }).first()).toBeVisible();
    await ready(adminPage);
    expect(await axe(adminPage)).toEqual([]);
  });

  test("nueva receta, vacía y con errores de validación", async ({ adminPage }) => {
    await adminPage.goto("/recetas/nueva");
    await expect(adminPage.locator("#rs-nombre")).toBeVisible();
    await ready(adminPage);
    expect(await axe(adminPage)).toEqual([]);
    await adminPage.locator("#rs-rx-od-eje").fill("300");
    await adminPage.getByRole("button", { name: "Guardar receta" }).click();
    await expect(adminPage.getByText(/Corrige \d campos? antes de guardar/)).toBeVisible();
    expect(await axe(adminPage)).toEqual([]);
  });

  test("detalle y diálogo de eliminar", async ({ adminPage }) => {
    await adminPage.goto(`/recetas/${RECETA_ID}`);
    await expect(adminPage.locator(".rs-front")).toBeVisible();
    await ready(adminPage);
    expect(await axe(adminPage)).toEqual([]);
    await adminPage.getByRole("button", { name: "Eliminar" }).click();
    await expect(adminPage.getByRole("dialog")).toBeVisible();
    expect(await axe(adminPage)).toEqual([]);
  });

  test("impresión", async ({ adminPage }) => {
    await openPrint(adminPage, RECETA_ID);
    expect(await axe(adminPage)).toEqual([]);
  });

  test("usuarios y diálogo de nuevo usuario", async ({ adminPage }) => {
    await adminPage.goto("/usuarios");
    await expect(adminPage.getByRole("table").getByRole("row")).not.toHaveCount(1);
    await ready(adminPage);
    expect(await axe(adminPage)).toEqual([]);
    await adminPage.getByRole("button", { name: "Nuevo usuario" }).click();
    await expect(adminPage.getByRole("dialog")).toBeVisible();
    expect(await axe(adminPage)).toEqual([]);
  });

  test("configuración", async ({ adminPage }) => {
    await adminPage.goto("/configuracion");
    await expect(adminPage.getByLabel("Nombre de la óptica")).toBeVisible();
    await ready(adminPage);
    expect(await axe(adminPage)).toEqual([]);
  });

  test.describe("con el tema oscuro (Tabaco)", () => {
    test.afterEach(async ({ adminApi }) => resetBrand(adminApi));

    test("login, historial, formulario y configuración", async ({ adminApi, adminPage, page }) => {
      const b = await (await adminApi.get("/api/settings")).json();
      const res = await adminApi.put("/api/settings", {
        data: {
          brand: { name: b.name, tagline: "", wordmarkFont: b.wordmarkFont, useWordmark: false },
          colors: SAMPLE_THEMES.tabaco.colors,
          professional: b.professional,
          micasOptions: b.micasOptions,
          printFooter: "",
          printMode: "color",
        },
      });
      expect(res.status()).toBe(200);
      await page.goto("/login");
      await expect(page.getByLabel("Usuario")).toBeVisible();
      expect(await axe(page)).toEqual([]);
      for (const url of ["/recetas", "/recetas/nueva", "/configuracion"]) {
        await adminPage.goto(url);
        await expect(adminPage.getByRole("heading", { level: 1 })).toBeVisible();
        await ready(adminPage);
        expect({ url, violations: await axe(adminPage) }).toEqual({ url, violations: [] });
      }
    });
  });
});
