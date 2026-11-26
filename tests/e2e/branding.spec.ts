import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { brandConfig, SAMPLE_THEMES } from "@/brand.config";
import { makeBigPng, makePng } from "../helpers/images";
import { BASE_URL, RECETA_ID } from "./support/data";
import { axe, expect, resetBrand, test, uniqueIp } from "./support/fixtures";
import { openPrint, printToPdf } from "./support/pdf";

const TMP = path.join("test-results", "logos");
function tmpFile(name: string, data: Buffer | string) {
  mkdirSync(TMP, { recursive: true });
  const file = path.join(TMP, name);
  writeFileSync(file, data);
  return file;
}

const cssVar = (page: Page, name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

async function saveConfig(page: Page) {
  await page.getByRole("button", { name: "Guardar configuración" }).click();
  await expect(page.getByText("Configuración guardada. Los cambios ya se ven en pantalla e impresión.")).toBeVisible();
}

test.describe("marca configurable (white-label)", () => {
  test.afterEach(async ({ adminApi }) => resetBrand(adminApi));

  test("nombre, optometrista, colores y logo se reflejan en login, formulario, detalle, título e impresión", async ({ adminPage, browser }) => {
    await adminPage.goto("/configuracion");
    await adminPage.getByLabel("Nombre de la óptica").fill("Óptica Vista Clara");
    await adminPage.getByLabel("Lema (opcional)").fill("Salud visual desde 1990");
    await adminPage.getByLabel("Título").fill("Dra.");
    await adminPage.getByLabel("Nombre", { exact: true }).fill("Ana Sofía Méndez");
    await adminPage.getByLabel("Cédula profesional (opcional)").fill("12345678");
    await adminPage.getByRole("button", { name: /Tabaco \(oscuro\)/ }).click();

    // Vista previa en vivo antes de guardar.
    const preview = adminPage.getByRole("complementary", { name: "Vista previa" });
    await expect(preview.locator(".rs-front")).toContainText("Dra. Ana Sofía Méndez");
    await expect(preview.locator(".rs-front")).toContainText("Óptica Vista Clara");
    await saveConfig(adminPage);

    await adminPage.locator("#logo-file").setInputFiles(tmpFile("logo.png", makePng(40, 12, [120, 60, 20])));
    await expect(adminPage.getByText("Logo actualizado.")).toBeVisible();
    await expect(adminPage.getByRole("img", { name: "Logo actual" })).toBeVisible();

    // Login (sesión nueva, sin caché del cliente)
    const anon = await browser.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { "x-forwarded-for": uniqueIp() } });
    const login = await anon.newPage();
    await login.goto("/login");
    await expect(login).toHaveTitle("Iniciar sesión | Óptica Vista Clara");
    await expect(login.getByRole("img", { name: "Óptica Vista Clara" })).toHaveAttribute("src", /\/api\/brand\/logo\?v=[a-f0-9]{16}/);
    await expect(login.getByText("Dra. Ana Sofía Méndez")).toBeVisible();
    expect(await cssVar(login, "--brand-primary")).toBe(SAMPLE_THEMES.tabaco.colors.primary);
    expect(await cssVar(login, "--brand-background")).toBe(SAMPLE_THEMES.tabaco.colors.background);
    const icon = await login.locator('link[rel="icon"]').first().getAttribute("href");
    expect(icon).toMatch(/\/api\/brand\/logo\?v=/);
    await anon.close();

    // Formulario
    await adminPage.goto("/recetas/nueva");
    await expect(adminPage).toHaveTitle("Nueva receta | Óptica Vista Clara");
    const sheet = adminPage.locator(".rs-front");
    await expect(sheet.getByRole("img", { name: "Óptica Vista Clara" })).toBeVisible();
    await expect(sheet).toContainText("Dra. Ana Sofía Méndez");
    await expect(sheet).toContainText("Céd. Prof. 12345678");
    await expect(sheet).toContainText("Salud visual desde 1990");
    await expect(adminPage.getByRole("banner").getByRole("img", { name: "Óptica Vista Clara" })).toBeVisible();

    // Detalle
    await adminPage.goto(`/recetas/${RECETA_ID}`);
    await expect(adminPage.locator(".rs-front")).toContainText("Dra. Ana Sofía Méndez");

    // Impresión (PDF): datos nuevos y el logo como imagen
    await openPrint(adminPage, RECETA_ID);
    const pages = await printToPdf(adminPage);
    expect(pages[0].text.toUpperCase()).toContain("DRA. ANA SOFÍA MÉNDEZ");
    expect(pages[0].text.toUpperCase()).not.toContain(brandConfig.professional.name.toUpperCase());
    expect(await adminPage.locator(".rs-logo img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(40);
  });

  test("logotipo textual con la fuente elegida cuando se activa", async ({ adminPage }) => {
    await adminPage.goto("/configuracion");
    await adminPage.locator("#logo-file").setInputFiles(tmpFile("logo2.png", makePng(30, 10)));
    await expect(adminPage.getByText("Logo actualizado.")).toBeVisible();
    await adminPage.getByLabel(/Usar logotipo textual/).check();
    // El radio está visualmente oculto: se elige con su tarjeta, como lo haría una persona.
    await adminPage.getByText("Dancing Script", { exact: true }).click();
    await expect(adminPage.getByRole("radio", { name: /Dancing Script/ })).toBeChecked();
    await saveConfig(adminPage);
    await adminPage.goto(`/recetas/${RECETA_ID}`);
    const wordmark = adminPage.locator(".rs-front .wordmark");
    await expect(wordmark).toHaveText(brandConfig.name);
    expect(await wordmark.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/Dancing/i);
    await expect(adminPage.locator(".rs-front .rs-logo img")).toHaveCount(0);
  });

  for (const [key, theme] of Object.entries(SAMPLE_THEMES)) {
    test(`tema ${theme.label}: se aplica, persiste al recargar y cumple contraste AA`, async ({ adminPage }) => {
      await adminPage.goto("/configuracion");
      await adminPage.getByRole("button", { name: new RegExp(theme.label.replace(/[()]/g, "\\$&")) }).click();
      await expect(adminPage.getByText("Todas las combinaciones cumplen el contraste WCAG AA")).toBeVisible();
      const changed = key !== "marino";
      if (changed) await saveConfig(adminPage);
      await adminPage.goto("/recetas");
      await adminPage.reload();
      await expect(adminPage.getByRole("link", { name: /Ver receta de/ }).first()).toBeVisible();
      expect(await cssVar(adminPage, "--brand-primary")).toBe(theme.colors.primary);
      expect(await cssVar(adminPage, "--brand-surface")).toBe(theme.colors.surface);
      const contrast = (await axe(adminPage)).filter((v) => v.id === "color-contrast");
      expect(contrast).toEqual([]);
    });
  }

  test("avisa cuando una combinación no cumple el contraste", async ({ adminPage }) => {
    await adminPage.goto("/configuracion");
    await adminPage.getByRole("textbox", { name: "Principal", exact: true }).fill("#C9D3E6");
    await expect(adminPage.getByText(/combinaciones? no cumple/)).toBeVisible();
    await expect(adminPage.getByText("Etiquetas sobre hoja").locator("..")).toContainText("mín. 4.5");
  });

  test("color inválido: error en el campo y no se guarda", async ({ adminPage, adminApi }) => {
    await adminPage.goto("/configuracion");
    await adminPage.getByRole("textbox", { name: "Principal", exact: true }).fill("azul");
    await expect(adminPage.getByText("Color hex inválido (ej. #1E3270)")).toBeVisible();
    await adminPage.getByRole("button", { name: "Guardar configuración" }).click();
    expect((await (await adminApi.get("/api/settings")).json()).colors.primary).toBe(brandConfig.colors.primary);
  });

  test("rechaza logos inválidos con un mensaje claro", async ({ adminPage }) => {
    await adminPage.goto("/configuracion");
    const input = adminPage.locator("#logo-file");
    const cases: [string, Buffer | string, string][] = [
      ["no-es-imagen.png", "esto no es una imagen", "Formato no permitido. Usa PNG, WebP o SVG."],
      ["grande.png", makeBigPng(), "El logo debe pesar 1 MB o menos"],
      ["script.svg", `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`, "El SVG contiene scripts o enlaces externos. Exporta el logo como PNG o un SVG simple."],
      ["externo.svg", `<svg xmlns="http://www.w3.org/2000/svg"><image href=https://evil.example/a.png /></svg>`, "El SVG contiene scripts o enlaces externos. Exporta el logo como PNG o un SVG simple."],
    ];
    for (const [name, data, message] of cases) {
      await input.setInputFiles(tmpFile(name, data));
      await expect(adminPage.getByRole("main").getByRole("alert").filter({ hasText: message })).toBeVisible();
    }
    await expect(adminPage.getByText("Sin logo subido", { exact: true })).toBeVisible();
  });

  test("el catálogo de micas editado aparece en la hoja de captura", async ({ adminPage }) => {
    await adminPage.goto("/configuracion");
    await adminPage.getByRole("button", { name: "Agregar opción" }).click();
    await adminPage.getByLabel("Opción de micas 7").fill("transitions gen 8");
    await adminPage.getByRole("button", { name: "Quitar opción 1" }).click();
    await saveConfig(adminPage);
    await adminPage.goto("/recetas/nueva");
    await expect(adminPage.getByRole("radio", { name: "TRANSITIONS GEN 8" })).toBeVisible();
    await expect(adminPage.getByRole("radio", { name: "MONOF BLANCO" })).toHaveCount(0);
  });

  test("se pueden vaciar lema, cédula y pie de página", async ({ adminPage }) => {
    await adminPage.goto("/configuracion");
    await adminPage.getByLabel("Lema (opcional)").fill("Lema temporal");
    await adminPage.getByLabel("Pie de la hoja (opcional)").fill("Pie temporal");
    await saveConfig(adminPage);
    await adminPage.getByLabel("Lema (opcional)").fill("");
    await adminPage.getByLabel("Pie de la hoja (opcional)").fill("");
    await saveConfig(adminPage);
    await adminPage.goto(`/recetas/${RECETA_ID}`);
    await expect(adminPage.locator(".rs-front")).not.toContainText("Lema temporal");
    await expect(adminPage.locator(".rs-reverse")).not.toContainText("Pie temporal");
  });

  test("tras un error al guardar se puede reintentar", async ({ adminPage }) => {
    await adminPage.goto("/configuracion");
    await adminPage.getByLabel("Nombre de la óptica").fill("Óptica Reintento");
    let fail = true;
    await adminPage.route("**/api/settings", (route) =>
      route.request().method() === "PUT" && fail ? route.fulfill({ status: 500, json: { error: "Falla temporal del servidor" } }) : route.continue(),
    );
    await adminPage.getByRole("button", { name: "Guardar configuración" }).click();
    await expect(adminPage.getByText("Falla temporal del servidor")).toBeVisible();
    fail = false;
    await expect(adminPage.getByRole("button", { name: "Guardar configuración" })).toBeEnabled();
    await saveConfig(adminPage);
  });

  test("restablecer vuelve a los valores de brand.config.ts", async ({ adminPage }) => {
    await adminPage.goto("/configuracion");
    await adminPage.getByLabel("Nombre de la óptica").fill("Óptica Temporal");
    await saveConfig(adminPage);
    await adminPage.getByRole("button", { name: "Restablecer valores por defecto" }).click();
    const dialog = adminPage.getByRole("dialog", { name: "¿Restablecer la configuración?" });
    await expect(dialog.getByRole("button", { name: "Cancelar" })).toBeFocused();
    await dialog.getByRole("button", { name: "Restablecer", exact: true }).click();
    await expect(adminPage.getByText("Se restablecieron los valores por defecto.")).toBeVisible();
    await expect(adminPage.getByLabel("Nombre de la óptica")).toHaveValue(brandConfig.name);
    await adminPage.goto("/recetas");
    await expect(adminPage).toHaveTitle(`Historial | ${brandConfig.name}`);
  });
});
