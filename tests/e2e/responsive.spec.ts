import type { Page } from "@playwright/test";
import { RECETA_ID } from "./support/data";
import { axe, expect, test } from "./support/fixtures";

const VIEWPORTS = [
  { name: "móvil", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "escritorio", width: 1280, height: 900 },
];

const PAGES = ["/recetas", "/recetas/nueva", `/recetas/${RECETA_ID}`, "/usuarios", "/configuracion"];

/** La página no se desborda a lo ancho (sólo la hoja A6 puede desplazarse dentro de su contenedor). */
async function horizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

for (const vp of VIEWPORTS) {
  test.describe(`${vp.name} (${vp.width} px)`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("ninguna página se desborda a lo ancho", async ({ adminPage, page }, testInfo) => {
      await page.goto("/login");
      await expect(page.getByLabel("Usuario")).toBeVisible();
      expect(await horizontalOverflow(page)).toBe(0);
      for (const url of PAGES) {
        await adminPage.goto(url);
        await expect(adminPage.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(adminPage.locator(".skeleton")).toHaveCount(0);
        expect({ url, overflow: await horizontalOverflow(adminPage) }).toEqual({ url, overflow: 0 });
        await testInfo.attach(`${vp.width}${url.replaceAll("/", "_")}.png`, { body: await adminPage.screenshot({ fullPage: true }), contentType: "image/png" });
      }
    });

    test("navegación: menú compacto en móvil, barra completa desde tablet", async ({ adminPage }) => {
      await adminPage.goto("/recetas");
      const menuButton = adminPage.getByRole("button", { name: "Menú" });
      if (vp.width < 768) {
        await expect(menuButton).toBeVisible();
        await expect(adminPage.locator("header nav").first()).toBeHidden();
        await menuButton.click();
        await expect(menuButton).toHaveAttribute("aria-expanded", "true");
        const mobile = adminPage.locator("#mobile-nav");
        await expect(mobile.getByRole("link")).toHaveText(["Nueva receta", "Historial", "Usuarios", "Configuración"]);
        await mobile.getByRole("link", { name: "Usuarios" }).click();
        await expect(adminPage).toHaveURL(/\/usuarios$/);
        await expect(mobile).toBeHidden();
      } else {
        await expect(menuButton).toBeHidden();
        await expect(adminPage.getByRole("navigation", { name: "Principal" }).first().getByRole("link", { name: "Configuración" })).toBeVisible();
      }
    });

    test("historial: columnas según el ancho y acciones siempre disponibles", async ({ adminPage }) => {
      await adminPage.goto("/recetas?q=juan");
      const row = adminPage.getByRole("table").getByRole("row").nth(1);
      await expect(row.getByRole("link", { name: /Imprimir examen de/ })).toBeVisible();
      await expect(row.getByRole("link", { name: /Ver receta de/ })).toBeVisible();
      const tel = adminPage.getByRole("columnheader", { name: "Teléfono" });
      const micas = adminPage.getByRole("columnheader", { name: "Micas" });
      if (vp.width < 768) await expect(tel).toBeHidden();
      else await expect(tel).toBeVisible();
      if (vp.width < 1024) await expect(micas).toBeHidden();
      else await expect(micas).toBeVisible();
      expect(await horizontalOverflow(adminPage)).toBe(0);
      expect(await axe(adminPage)).toEqual([]);
    });

    test("la hoja A6 cabe o se desplaza dentro de su contenedor, sin recortar el borde izquierdo", async ({ adminPage }) => {
      await adminPage.goto("/recetas/nueva");
      const viewport = adminPage.locator(".rs-zoomable");
      await expect(viewport).toBeVisible();
      const m = await viewport.evaluate((el) => {
        const sheet = el.querySelector(".rs-page")!.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return { scrollable: el.scrollWidth > el.clientWidth + 1, sheetLeft: sheet.left - box.left, scrollLeft: el.scrollLeft };
      });
      expect(m.sheetLeft).toBeGreaterThanOrEqual(0);
      expect(m.scrollable).toBe(vp.width < 768);
      // Se puede escribir en el campo más a la derecha (Fecha) en cualquier ancho.
      await adminPage.locator("#rs-tel").scrollIntoViewIfNeeded();
      await adminPage.locator("#rs-tel").fill("618 000 0000");
      await expect(adminPage.locator("#rs-tel")).toHaveValue("618 000 0000");
    });

    test("los diálogos caben en pantalla", async ({ adminPage }) => {
      await adminPage.goto("/usuarios");
      await adminPage.getByRole("button", { name: "Nuevo usuario" }).click();
      const box = await adminPage.getByRole("dialog").boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(vp.width);
    });
  });
}
