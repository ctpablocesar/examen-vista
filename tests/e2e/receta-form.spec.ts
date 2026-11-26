import type { Page } from "@playwright/test";
import { BASE_URL, RECETA, RECETA_ID, USERS } from "./support/data";
import { db, expect, test } from "./support/fixtures";
import { stubPrint } from "./support/pdf";

const field = (page: Page, id: string) => page.locator(`#rs-${id}`);

async function fillAll(page: Page, nombre: string) {
  const values: Record<string, string> = {
    nombre,
    tel: "618 555 12 34",
    "avSC-od": "20/40",
    "avSC-oi": "20/60",
    "rxAnterior-od": "-1.00 x 180",
    "rxAnterior-oi": "-1.25 x 175",
    "rx-od-esf": "-1.25",
    "rx-od-cyl": "-0.50",
    "rx-od-eje": "180",
    "rx-od-add": "+2.00",
    "rx-oi-esf": "-1,50",
    "rx-oi-cyl": "-0.75",
    "rx-oi-eje": "0",
    "rx-oi-add": "+2.00",
    di: "64",
    alturaBif: "18",
    "avCC-od": "20/20",
    "avCC-oi": "20/25",
    "queratometrias-od-valor": "43.25",
    "queratometrias-od-ac": "44.00",
    "queratometrias-oi-valor": "43.50",
    "queratometrias-oi-ac": "44.25",
    hipertenso: "Sí, controlado",
    diabetico: "No",
    otros: "Cirugía 2019",
    edad: "58",
    ocupacion: "Profesor",
    observaciones: "Control en 12 meses.",
  };
  for (const [id, v] of Object.entries(values)) await field(page, id).fill(v);
  await page.getByRole("radio", { name: "BIF PROGRESIVO BCO" }).check();
}

test.describe("formulario de receta", () => {
  test.afterAll(async () => {
    await (await db()).collection("recetas").deleteMany({ nombre: /^Formulario E2E/ });
  });

  test("valores por defecto: fecha de hoy y Revisó con el usuario de la sesión", async ({ adminPage }) => {
    await adminPage.goto("/recetas/nueva");
    await expect(field(adminPage, "fecha")).toHaveValue("2026-01-15");
    await expect(field(adminPage, "reviso")).toHaveValue(USERS.admin.name);
    await expect(field(adminPage, "nombre")).toHaveValue("");
    await expect(adminPage.getByRole("radio", { checked: true })).toHaveCount(0);
  });

  test("validación por campo: errores en la línea, resumen enlazado y contador del reverso", async ({ adminPage }) => {
    await adminPage.goto("/recetas/nueva");
    await field(adminPage, "rx-od-esf").fill("abc");
    await field(adminPage, "rx-od-eje").fill("200");
    await field(adminPage, "edad").fill("200");
    await field(adminPage, "tel").fill("618-ABC");
    let posted = false;
    adminPage.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/recetas")) posted = true;
    });
    await adminPage.getByRole("button", { name: "Guardar receta" }).click();

    const summary = adminPage.getByRole("main").getByRole("alert").filter({ hasText: "Corrige" });
    await expect(summary).toContainText("Corrige 5 campos antes de guardar");
    for (const t of ["Nombre: Escribe el nombre del paciente", "Rx OD ESF: Usa un valor como -1.25 o +0.50", "Rx OD EJE: Eje entre 0 y 180", "Edad: Edad entre 0 y 120", "Teléfono: Sólo números, espacios y + - ( )"]) {
      await expect(summary).toContainText(t);
    }
    await expect(field(adminPage, "rx-od-eje")).toHaveAttribute("aria-invalid", "true");
    await expect(adminPage.locator("#rs-rx-od-eje-err")).toHaveText("Eje entre 0 y 180");
    await expect(adminPage.getByRole("navigation", { name: "Caras de la hoja" }).getByRole("button", { name: /Reverso/ })).toContainText("1");

    await summary.getByRole("button", { name: /Rx OD EJE/ }).click();
    await expect(field(adminPage, "rx-od-eje")).toBeFocused();

    // Al corregir, el error de ese campo desaparece.
    await field(adminPage, "rx-od-eje").fill("90");
    await expect(adminPage.locator("#rs-rx-od-eje-err")).toHaveCount(0);
    await expect(summary).toContainText("Corrige 4 campos");
    expect(posted).toBe(false);
  });

  test("Ctrl+S guarda (y valida) desde cualquier campo", async ({ adminPage }) => {
    await adminPage.goto("/recetas/nueva");
    await field(adminPage, "tel").click();
    await adminPage.keyboard.press("ControlOrMeta+s");
    await expect(adminPage.getByText("Corrige 1 campo antes de guardar")).toBeVisible();
  });

  test("llenar frente y reverso, guardar, diálogo con foco en Imprimir examen; Esc abre la receta", async ({ adminPage, adminApi }) => {
    await adminPage.goto("/recetas/nueva");
    await fillAll(adminPage, "Formulario E2E Uno");
    await adminPage.getByRole("navigation", { name: "Caras de la hoja" }).getByRole("button", { name: "Reverso" }).click();
    await expect(field(adminPage, "observaciones")).toBeInViewport();
    await adminPage.getByRole("button", { name: "Guardar receta" }).click();

    const dialog = adminPage.getByRole("dialog", { name: "Receta guardada" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button")).toHaveText(["Imprimir examen", "Ver receta", "Nueva receta"]);
    await expect(dialog.getByRole("button", { name: "Imprimir examen" })).toBeFocused();

    await adminPage.keyboard.press("Escape");
    await expect(adminPage).toHaveURL(/\/recetas\/[a-f0-9]{24}$/);
    const id = adminPage.url().split("/").pop()!;
    await expect(adminPage.getByRole("heading", { name: "Formulario E2E Uno", level: 1 })).toBeVisible();
    await expect(adminPage.getByText(`Examen del 15/01/2026, capturado por ${USERS.admin.name}.`)).toBeVisible();

    const saved = await (await adminApi.get(`/api/recetas/${id}`)).json();
    expect(saved).toMatchObject({
      fecha: "2026-01-15",
      tel: "618 555 12 34",
      rx: { od: { esf: "-1.25", cyl: "-0.50", eje: "180", add: "+2.00" }, oi: { esf: "-1.50", cyl: "-0.75", eje: "0", add: "+2.00" } },
      micas: "BIF PROGRESIVO BCO",
      queratometrias: { od: { valor: "43.25", ac: "44.00" }, oi: { valor: "43.50", ac: "44.25" } },
      hipertenso: "Sí, controlado",
      otros: "Cirugía 2019",
      edad: "58",
      reviso: USERS.admin.name,
      createdBy: { name: USERS.admin.name },
    });
    // La lista se actualizó (se invalidó la caché de la consulta).
    await adminPage.getByRole("link", { name: "Historial" }).first().click();
    await adminPage.getByLabel("Buscar por nombre o teléfono").fill("Formulario E2E Uno");
    await expect(adminPage.getByRole("link", { name: "Formulario E2E Uno", exact: true })).toBeVisible();
  });

  test("Enter en el diálogo abre la impresión; Nueva receta deja el formulario limpio", async ({ operadorPage }) => {
    await stubPrint(operadorPage);
    await operadorPage.goto("/recetas/nueva");
    await field(operadorPage, "nombre").fill("Formulario E2E Dos");
    await operadorPage.getByRole("button", { name: "Guardar receta" }).click();
    await expect(operadorPage.getByRole("dialog", { name: "Receta guardada" })).toBeVisible();
    await operadorPage.getByRole("dialog").getByRole("button", { name: "Nueva receta" }).click();
    await expect(operadorPage.getByRole("dialog")).toBeHidden();
    await expect(field(operadorPage, "nombre")).toHaveValue("");
    await expect(field(operadorPage, "nombre")).toBeFocused();
    await expect(field(operadorPage, "reviso")).toHaveValue(USERS.operador.name);

    await field(operadorPage, "nombre").fill("Formulario E2E Tres");
    await operadorPage.getByRole("button", { name: "Guardar receta" }).click();
    await expect(operadorPage.getByRole("dialog").getByRole("button", { name: "Imprimir examen" })).toBeFocused();
    await operadorPage.keyboard.press("Enter");
    await expect(operadorPage).toHaveURL(/\/recetas\/[a-f0-9]{24}\/imprimir\?from=%2Frecetas%2F[a-f0-9]{24}$/);
    // Next conserva oculta la página anterior: sólo cuentan las hojas visibles de la impresión.
    await expect(operadorPage.locator("main .rs-page:visible")).toHaveCount(2);
    await expect(operadorPage.locator(".rs-front:visible")).toContainText("Formulario E2E Tres");
  });

  test("doble clic en Guardar crea una sola receta", async ({ operadorPage }) => {
    await operadorPage.goto("/recetas/nueva");
    await field(operadorPage, "nombre").fill("Formulario E2E Único");
    await operadorPage.getByRole("button", { name: "Guardar receta" }).dblclick();
    await expect(operadorPage.getByRole("dialog", { name: "Receta guardada" })).toBeVisible();
    expect(await (await db()).collection("recetas").countDocuments({ nombre: "Formulario E2E Único" })).toBe(1);
    await (await db()).collection("recetas").deleteMany({ nombre: "Formulario E2E Único" });
  });

  test("admin edita una receta y queda registrada la modificación", async ({ adminPage, adminApi }) => {
    const { id } = await (await adminApi.post("/api/recetas", { data: { ...RECETA, nombre: "Formulario E2E Editar" } })).json();
    await adminPage.goto(`/recetas/${id}`);
    await adminPage.getByRole("button", { name: "Editar" }).click();
    await expect(field(adminPage, "nombre")).toHaveValue("Formulario E2E Editar");
    await field(adminPage, "edad").fill("61");
    await field(adminPage, "rx-od-eje").fill("181");
    await adminPage.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(adminPage.getByText("Corrige 1 campo antes de guardar")).toBeVisible();
    await field(adminPage, "rx-od-eje").fill("175");
    await adminPage.getByRole("button", { name: "Guardar cambios" }).click();
    const dialog = adminPage.getByRole("dialog", { name: "Cambios guardados" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Ver receta" }).click();
    await expect(adminPage.getByRole("button", { name: "Editar" })).toBeVisible();
    await expect(adminPage.locator(".rs-reverse")).toContainText("61");
    await expect(adminPage.locator(".rs-front")).toContainText("175");
    await expect(adminPage.getByText(/Última modificación:/)).toBeVisible();
    expect((await (await adminApi.get(`/api/recetas/${id}`)).json()).edad).toBe("61");
  });

  test("cancelar la edición no guarda cambios", async ({ adminPage, adminApi }) => {
    await adminPage.goto(`/recetas/${RECETA_ID}`);
    await adminPage.getByRole("button", { name: "Editar" }).click();
    await field(adminPage, "edad").fill("99");
    await adminPage.getByRole("button", { name: "Cancelar" }).click();
    await expect(adminPage.getByRole("button", { name: "Editar" })).toBeVisible();
    expect((await (await adminApi.get(`/api/recetas/${RECETA_ID}`)).json()).edad).toBe(RECETA.edad);
  });

  test("error del servidor (mica retirada del catálogo) se muestra en el campo", async ({ adminPage }) => {
    await adminPage.goto("/recetas/nueva");
    await field(adminPage, "nombre").fill("Formulario E2E Mica");
    await adminPage.getByRole("radio", { name: "MONOF BLANCO" }).check();
    // Otro admin quita esa mica del catálogo mientras se captura.
    const b = await (await adminPage.request.get("/api/settings")).json();
    const res = await adminPage.request.put("/api/settings", {
      data: {
        brand: { name: b.name, tagline: b.tagline, wordmarkFont: b.wordmarkFont, useWordmark: false },
        colors: b.colors,
        professional: b.professional,
        micasOptions: b.micasOptions.filter((m: string) => m !== "MONOF BLANCO"),
        printFooter: b.printFooter,
        printMode: b.printMode,
      },
    });
    expect(res.status()).toBe(200);
    await adminPage.getByRole("button", { name: "Guardar receta" }).click();
    await expect(adminPage.getByRole("main").getByRole("alert").filter({ hasText: "Corrige" })).toContainText("Micas: Elige una opción del catálogo");
    await expect(adminPage.locator("#rs-micas-err")).toHaveText("Elige una opción del catálogo");
    expect(await (await db()).collection("recetas").countDocuments({ nombre: "Formulario E2E Mica" })).toBe(0);
    await adminPage.request.post("/api/settings/reset");
  });

  test("detalle en solo lectura con el mismo diseño, y su botón Imprimir", async ({ operadorPage }) => {
    await operadorPage.goto(`/recetas/${RECETA_ID}`);
    await expect(operadorPage.locator(".rs-page")).toHaveCount(2);
    await expect(operadorPage.locator(".rs-page input, .rs-page textarea")).toHaveCount(0);
    await expect(operadorPage.locator(".rs-front")).toContainText(RECETA.nombre);
    await expect(operadorPage.locator('.rs-mica[data-checked="true"]')).toHaveText(/BIF FT PHOTOGREY/);
    await operadorPage.getByRole("link", { name: "Imprimir" }).click();
    await expect(operadorPage).toHaveURL(`${BASE_URL}/recetas/${RECETA_ID}/imprimir?from=%2Frecetas%2F${RECETA_ID}`);
  });
});
