import { brandConfig, SAMPLE_THEMES } from "@/brand.config";
import { RECETA, RECETA_ID, RECETA_LARGA_ID } from "./support/data";
import { expect, resetBrand, test } from "./support/fixtures";
import { isGray, openPrint, printToPdf } from "./support/pdf";

const A6 = { w: 148, h: 105 };
const expectA6 = (p: { widthMm: number; heightMm: number }) => {
  expect(p.widthMm).toBeGreaterThan(A6.w - 0.5);
  expect(p.widthMm).toBeLessThan(A6.w + 0.5);
  expect(p.heightMm).toBeGreaterThan(A6.h - 0.5);
  expect(p.heightMm).toBeLessThan(A6.h + 0.5);
};
const upper = (s: string) => s.toLocaleUpperCase("es-MX");

test.describe("impresión A6", () => {
  test.afterEach(async ({ adminApi }) => resetBrand(adminApi));

  test("Ambos: 2 páginas A6 apaisadas, frente y reverso con su contenido", async ({ operadorPage }) => {
    await openPrint(operadorPage, RECETA_ID);
    const pages = await printToPdf(operadorPage);
    expect(pages).toHaveLength(2);
    pages.forEach(expectA6);
    const [front, back] = pages.map((p) => upper(p.text));
    for (const t of ["EXAMEN DE LA VISTA", upper(RECETA.nombre), "618 811 62 25", "-1.25", "+2.00", "BIF FT PHOTOGREY", "QUERATOMETRÍAS", "15/01/2026", upper(brandConfig.professional.name)]) {
      expect(front).toContain(t);
    }
    for (const t of ["OBSERVACIONES:", "SÍ, CONTROLADO", "PROFESOR", "REVISÓ:", "ADMIN PRUEBAS"]) expect(back).toContain(t);
    expect(back).not.toContain("EXAMEN DE LA VISTA");
    expect(front).not.toContain("PROFESOR");
  });

  test("Frente y Reverso por separado: 1 página cada uno", async ({ operadorPage }) => {
    for (const [lado, must, mustNot] of [
      ["front", "EXAMEN DE LA VISTA", "REVISÓ:"],
      ["back", "REVISÓ:", "EXAMEN DE LA VISTA"],
    ] as const) {
      await openPrint(operadorPage, RECETA_ID, `auto=0&lado=${lado}`);
      const pages = await printToPdf(operadorPage);
      expect(pages).toHaveLength(1);
      expectA6(pages[0]);
      expect(upper(pages[0].text)).toContain(must);
      expect(upper(pages[0].text)).not.toContain(mustNot);
    }
  });

  test("el selector Imprimir: Frente / Reverso / Ambos cambia lo que se imprime", async ({ operadorPage }) => {
    await openPrint(operadorPage, RECETA_ID);
    const group = operadorPage.getByRole("group", { name: "Qué imprimir" });
    await expect(group.getByRole("radio", { name: "Ambos" })).toBeChecked();
    await group.getByText("Reverso", { exact: true }).click();
    await expect(operadorPage.locator(".rs-page")).toHaveCount(1);
    await operadorPage.locator('[data-print-ready="true"]').waitFor();
    const pages = await printToPdf(operadorPage);
    expect(pages).toHaveLength(1);
    expect(upper(pages[0].text)).toContain("OBSERVACIONES:");
    await group.getByText("Ambos", { exact: true }).click();
    await expect(operadorPage.locator(".rs-page")).toHaveCount(2);
  });

  test("la interfaz de la app no aparece en la impresión", async ({ operadorPage }) => {
    await openPrint(operadorPage, RECETA_ID);
    await operadorPage.emulateMedia({ media: "print" });
    await expect(operadorPage.getByRole("button", { name: "Imprimir" })).toBeHidden();
    await expect(operadorPage.getByText(/en el diálogo de impresión selecciona papel/)).toBeHidden();
    await expect(operadorPage.locator(".rs-page").first()).toBeVisible();
    const pages = await printToPdf(operadorPage);
    expect(pages.map((p) => p.text).join(" ")).not.toMatch(/Regresar|Tip:|Imprimir:/);
  });

  test("receta con textos al máximo: sin desbordes ni páginas extra", async ({ adminPage }) => {
    await openPrint(adminPage, RECETA_LARGA_ID);
    await adminPage.emulateMedia({ media: "print" });
    const overflow = await adminPage.evaluate(() =>
      [...document.querySelectorAll(".rs-page")].map((p) => {
        const box = p.getBoundingClientRect();
        const inner = p.querySelector(".rs-frame-inner")!;
        const outside = [...p.querySelectorAll("*")].filter((el) => {
          const b = el.getBoundingClientRect();
          return b.width > 0 && (b.right > box.right + 0.5 || b.bottom > box.bottom + 0.5);
        }).length;
        return { outside, inner: inner.scrollHeight - inner.clientHeight, w: Math.round(box.width), h: Math.round(box.height) };
      }),
    );
    // 148 × 104.8 mm a 96 dpi
    expect(overflow).toEqual([
      { outside: 0, inner: 0, w: 559, h: 396 },
      { outside: 0, inner: 0, w: 559, h: 396 },
    ]);
    const pages = await printToPdf(adminPage);
    expect(pages).toHaveLength(2);
  });

  test("a color: marco y etiquetas con el color principal (contraste asegurado sobre papel)", async ({ operadorPage }) => {
    await openPrint(operadorPage, RECETA_ID);
    await operadorPage.emulateMedia({ media: "print" });
    const border = await operadorPage.locator(".rs-frame").first().evaluate((el) => getComputedStyle(el).borderTopColor);
    expect(border).toBe("rgb(30, 50, 112)");
    const pages = await printToPdf(operadorPage);
    expect([...pages[0].colors]).toContain("#1E3270");
  });

  test("monocromo: todo en tinta negra/gris, sin colores", async ({ adminApi, operadorPage }) => {
    const current = await (await adminApi.get("/api/settings")).json();
    const res = await adminApi.put("/api/settings", {
      data: {
        brand: { name: current.name, tagline: current.tagline, wordmarkFont: current.wordmarkFont, useWordmark: false },
        colors: current.colors,
        professional: current.professional,
        micasOptions: current.micasOptions,
        printFooter: current.printFooter,
        printMode: "mono",
      },
    });
    expect(res.status()).toBe(200);
    await openPrint(operadorPage, RECETA_ID);
    await expect(operadorPage.locator("html")).toHaveAttribute("data-print-mode", "mono");
    await operadorPage.emulateMedia({ media: "print" });
    const border = await operadorPage.locator(".rs-frame").first().evaluate((el) => getComputedStyle(el).borderTopColor);
    expect(border).toBe("rgb(0, 0, 0)");
    const pages = await printToPdf(operadorPage);
    expect(pages).toHaveLength(2);
    const colors = pages.flatMap((p) => [...p.colors]);
    expect(colors.length).toBeGreaterThan(0);
    expect(colors.filter((c) => !isGray(c))).toEqual([]);
  });

  test("tema oscuro: la hoja se imprime en papel blanco con tinta legible", async ({ adminApi, operadorPage }) => {
    const current = await (await adminApi.get("/api/settings")).json();
    await adminApi.put("/api/settings", {
      data: {
        brand: { name: current.name, tagline: "", wordmarkFont: current.wordmarkFont, useWordmark: false },
        colors: SAMPLE_THEMES.tabaco.colors,
        professional: current.professional,
        micasOptions: current.micasOptions,
        printFooter: "",
        printMode: "color",
      },
    });
    await openPrint(operadorPage, RECETA_ID);
    await operadorPage.emulateMedia({ media: "print" });
    const styles = await operadorPage.locator(".rs-page").first().evaluate((el) => ({
      bg: getComputedStyle(el).backgroundColor,
      ink: getComputedStyle(el.querySelector(".rs-value")!).color,
    }));
    expect(styles.bg).toBe("rgb(255, 255, 255)");
    const [r, g, b] = styles.ink.match(/\d+/g)!.map(Number);
    // Tinta oscura (el texto claro del tema oscuro se oscurece para papel).
    expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeLessThan(90);
  });

  test("impresión automática: espera la hoja lista, llama a print una vez y al terminar vuelve al historial", async ({ operadorPage }) => {
    await openPrint(operadorPage, RECETA_ID, `from=${encodeURIComponent(`/recetas/${RECETA_ID}`)}`);
    await expect.poll(() => operadorPage.evaluate(() => (window as unknown as { __printCalls: number }).__printCalls)).toBe(1);
    await expect(operadorPage).toHaveTitle(/Examen Juan Pérez Rodríguez 15-01-2026/);
    await operadorPage.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(operadorPage).toHaveURL(/\/recetas$/);
  });

  test("con ?auto=0 no imprime solo; el botón Imprimir sí", async ({ operadorPage }) => {
    await openPrint(operadorPage, RECETA_ID);
    expect(await operadorPage.evaluate(() => (window as unknown as { __printCalls: number }).__printCalls)).toBe(0);
    await operadorPage.getByRole("button", { name: "Imprimir", exact: true }).click();
    await expect.poll(() => operadorPage.evaluate(() => (window as unknown as { __printCalls: number }).__printCalls)).toBe(1);
  });

  test("Regresar sólo apunta a rutas internas (evita open redirect)", async ({ operadorPage }) => {
    for (const [from, expected] of [
      [`/recetas/${RECETA_ID}`, `/recetas/${RECETA_ID}`],
      ["/\\evil.example", "/recetas"],
      ["//evil.example", "/recetas"],
      ["https://evil.example", "/recetas"],
    ]) {
      await openPrint(operadorPage, RECETA_ID, `auto=0&from=${encodeURIComponent(from)}`);
      await expect(operadorPage.getByRole("link", { name: "Regresar" })).toHaveAttribute("href", expected);
    }
  });

  test("receta inexistente: página de no encontrado, sin imprimir", async ({ operadorPage }) => {
    await operadorPage.addInitScript(() => {
      (window as unknown as { __printCalls: number }).__printCalls = 0;
      window.print = () => {
        (window as unknown as { __printCalls: number }).__printCalls += 1;
      };
    });
    await operadorPage.goto("/recetas/665000000000000000000999/imprimir");
    await expect(operadorPage.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
    await expect(operadorPage.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
    await expect(operadorPage.locator(".rs-page")).toHaveCount(0);
    expect(await operadorPage.evaluate(() => (window as unknown as { __printCalls: number }).__printCalls)).toBe(0);
  });

  test("capturas de la hoja impresa (frente y reverso) coinciden con la referencia", async ({ operadorPage }) => {
    await openPrint(operadorPage, RECETA_ID);
    await operadorPage.emulateMedia({ media: "print" });
    await expect(operadorPage.locator(".rs-front")).toHaveScreenshot("hoja-frente.png");
    await expect(operadorPage.locator(".rs-reverse")).toHaveScreenshot("hoja-reverso.png");
  });
});
