import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type APIRequestContext, type Page } from "@playwright/test";
import mongoose from "mongoose";
import { assertLocalMongo } from "../../setup/guard";
import { BASE_URL, FIXED_NOW, USERS } from "./data";
import { AUTH } from "./global-setup";

export { expect };

let connection: mongoose.Connection | null = null;

/** Conexión directa a la base E2E (sólo en memoria) para preparar y verificar datos. */
export async function db() {
  if (!connection) {
    connection = await mongoose.createConnection(assertLocalMongo(process.env.E2E_MONGO_URI)).asPromise();
  }
  return connection.db!;
}

let ipCounter = 0;
/** IP de cliente única por contexto: el límite de intentos de login no se contamina entre pruebas. */
export const uniqueIp = () => `10.${(process.pid % 200) + 1}.${Math.floor(++ipCounter / 250)}.${(ipCounter % 250) + 1}`;

type Fixtures = {
  /** Página con el reloj fijado (fecha "de hoy" = 15/01/2026). */
  page: Page;
  adminPage: Page;
  operadorPage: Page;
  adminApi: APIRequestContext;
  operadorApi: APIRequestContext;
  consoleErrors: string[];
};

/** page.goto que además espera a que React haya hidratado (evita escribir en inputs aún no interactivos). */
function waitHydrationOnGoto(page: Page) {
  const goto = page.goto.bind(page);
  page.goto = async (url, options) => {
    const response = await goto(url, options);
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === "true");
    return response;
  };
}

async function prepare(page: Page, errors: string[]) {
  waitHydrationOnGoto(page);
  await page.clock.setFixedTime(new Date(FIXED_NOW));
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
}

export const test = base.extend<Fixtures>({
  consoleErrors: async ({}, provide) => {
    const errors: string[] = [];
    await provide(errors);
    // En ninguna prueba debe haber excepciones sin capturar ni errores de hidratación de React.
    const fatal = errors.filter((e) => e.startsWith("pageerror:") || /Minified React error|Hydration|hydrat/i.test(e));
    expect(fatal, "errores de JavaScript en la página").toEqual([]);
  },
  page: async ({ browser, consoleErrors, viewport, locale, timezoneId }, provide) => {
    const ctx = await browser.newContext({ viewport, locale, timezoneId, deviceScaleFactor: 1, baseURL: BASE_URL, extraHTTPHeaders: { "x-forwarded-for": uniqueIp() } });
    const page = await ctx.newPage();
    await prepare(page, consoleErrors);
    await provide(page);
    await ctx.close();
  },
  adminPage: async ({ browser, consoleErrors, viewport, locale, timezoneId }, provide) => {
    const ctx = await browser.newContext({ viewport, locale, timezoneId, deviceScaleFactor: 1, baseURL: BASE_URL, storageState: AUTH.admin });
    const page = await ctx.newPage();
    await prepare(page, consoleErrors);
    await provide(page);
    await ctx.close();
  },
  operadorPage: async ({ browser, consoleErrors, viewport, locale, timezoneId }, provide) => {
    const ctx = await browser.newContext({ viewport, locale, timezoneId, deviceScaleFactor: 1, baseURL: BASE_URL, storageState: AUTH.operador });
    const page = await ctx.newPage();
    await prepare(page, consoleErrors);
    await provide(page);
    await ctx.close();
  },
  adminApi: async ({ playwright }, provide) => {
    const ctx = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH.admin });
    await provide(ctx);
    await ctx.dispose();
  },
  operadorApi: async ({ playwright }, provide) => {
    const ctx = await playwright.request.newContext({ baseURL: BASE_URL, storageState: AUTH.operador });
    await provide(ctx);
    await ctx.dispose();
  },
});

/** Inicia sesión por la interfaz. */
export async function loginUI(page: Page, username: string, password: string, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Usuario").fill(username);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

/** Restablece la marca por la API (invalida la caché de Next como en producción). */
export async function resetBrand(api: APIRequestContext) {
  const res = await api.post("/api/settings/reset");
  expect(res.status()).toBe(200);
}

/** Escaneo axe completo (WCAG 2.x A/AA). Devuelve todas las violaciones. */
export async function axe(page: Page) {
  // Espera a que terminen las transiciones finitas (p. ej. la entrada de un diálogo) para medir colores finales.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.effect?.getTiming().iterations === Infinity || a.playState !== "running"),
  );
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  return results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(" ")).slice(0, 5) }));
}

export { USERS };
