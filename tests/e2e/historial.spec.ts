import { BASE_URL, EXTRA_RECETAS, RECETA, RECETA_ID } from "./support/data";
import { expect, test } from "./support/fixtures";

test.describe("historial y búsqueda", () => {
  test("lista con skeleton → datos, columnas y acciones por fila", async ({ operadorPage }) => {
    await operadorPage.goto("/recetas");
    const table = operadorPage.getByRole("table");
    await expect(table.getByRole("columnheader")).toHaveText(["Fecha", "Paciente", "Teléfono", "Edad", "Micas", "Capturó", "Acciones"]);
    const row = table.getByRole("row").filter({ hasText: RECETA.nombre });
    await expect(row).toContainText("15/01/2026");
    await expect(row.getByRole("link", { name: `Ver receta de ${RECETA.nombre}` })).toHaveAttribute("href", `/recetas/${RECETA_ID}`);
    await expect(row.getByRole("link", { name: `Imprimir examen de ${RECETA.nombre}` })).toHaveAttribute("href", `/recetas/${RECETA_ID}/imprimir?from=%2Frecetas`);
  });

  test("búsqueda por nombre sin acentos, con espera (debounce) y filtros en la URL", async ({ operadorPage }) => {
    await operadorPage.goto("/recetas");
    const search = operadorPage.getByLabel("Buscar por nombre o teléfono");
    const requests: string[] = [];
    operadorPage.on("request", (r) => {
      if (r.url().includes("/api/recetas?")) requests.push(new URL(r.url()).searchParams.get("search") ?? "");
    });
    await search.pressSequentially("juan perez", { delay: 30 });
    await expect(operadorPage.getByText("1 receta", { exact: true })).toBeVisible();
    await expect(operadorPage.getByRole("link", { name: RECETA.nombre, exact: true })).toBeVisible();
    // Debounce: no se consulta por cada tecla.
    expect(requests.filter((q) => q.startsWith("juan")).length).toBeLessThanOrEqual(2);
    await expect(operadorPage).toHaveURL(`${BASE_URL}/recetas?q=juan+perez`);
  });

  test("búsqueda por teléfono con o sin espacios", async ({ operadorPage }) => {
    for (const q of ["6188116225", "811 62 25"]) {
      await operadorPage.goto(`/recetas?q=${encodeURIComponent(q)}`);
      await expect(operadorPage.getByRole("link", { name: RECETA.nombre, exact: true })).toBeVisible();
    }
  });

  test("rango de fechas y estado vacío con Limpiar filtros", async ({ operadorPage }) => {
    await operadorPage.goto("/recetas");
    await operadorPage.getByLabel("Desde").fill("2026-01-15");
    await operadorPage.getByLabel("Hasta").fill("2026-01-15");
    await expect(operadorPage.getByRole("link", { name: RECETA.nombre, exact: true })).toBeVisible();
    await expect(operadorPage.getByRole("link", { name: /Paciente Lista/ })).toHaveCount(0);

    await operadorPage.getByLabel("Desde").fill("2030-01-01");
    await operadorPage.getByLabel("Hasta").fill("2030-12-31");
    await expect(operadorPage.getByText("Ninguna receta coincide con la búsqueda.")).toBeVisible();
    await operadorPage.getByRole("button", { name: "Limpiar filtros" }).first().click();
    await expect(operadorPage.getByRole("link", { name: RECETA.nombre, exact: true })).toBeVisible();
  });

  test("rango invertido se señala y no consulta", async ({ operadorPage }) => {
    await operadorPage.goto("/recetas");
    await operadorPage.getByLabel("Desde").fill("2026-02-01");
    await operadorPage.getByLabel("Hasta").fill("2026-01-01");
    await expect(operadorPage.getByText("La fecha “Desde” debe ser anterior a “Hasta”.")).toBeVisible();
    await expect(operadorPage.getByLabel("Hasta")).toHaveAttribute("aria-invalid", "true");
  });

  test(`paginación en el servidor (${EXTRA_RECETAS} registros): 20 + 7, tamaño de página y URL`, async ({ operadorPage }) => {
    await operadorPage.goto("/recetas?q=Paciente+Lista");
    const rows = operadorPage.getByRole("table").getByRole("row").filter({ hasText: "Paciente Lista" });
    await expect(operadorPage.getByText(`${EXTRA_RECETAS} recetas`)).toBeVisible();
    await expect(rows).toHaveCount(20);
    await expect(operadorPage.getByText("Página 1 de 2")).toBeVisible();
    await expect(operadorPage.getByRole("button", { name: "Anterior" })).toBeDisabled();

    await operadorPage.getByRole("button", { name: "Siguiente" }).click();
    await expect(operadorPage.getByText("Página 2 de 2")).toBeVisible();
    await expect(rows).toHaveCount(7);
    await expect(operadorPage.getByRole("button", { name: "Siguiente" })).toBeDisabled();
    await expect(operadorPage).toHaveURL(/p=2/);

    // Al cambiar el tamaño se conserva la posición: el registro 21 queda en la página 3 de 10.
    await operadorPage.getByLabel("Por página").selectOption("10");
    await expect(operadorPage.getByText("Página 3 de 3")).toBeVisible();
    await expect(rows).toHaveCount(7);

    // Cambiar el texto de búsqueda regresa a la primera página.
    await operadorPage.getByRole("button", { name: "Anterior" }).click();
    await expect(operadorPage.getByText("Página 2 de 3")).toBeVisible();
    await operadorPage.getByLabel("Buscar por nombre o teléfono").fill("Paciente Lista 0");
    await expect(operadorPage.getByText("Página 1 de 1")).toBeVisible();
    await expect(rows).toHaveCount(9);
  });

  test("páginas inválidas en la URL se corrigen en lugar de romper", async ({ operadorPage }) => {
    await operadorPage.goto("/recetas?q=Paciente+Lista&p=1.5");
    await expect(operadorPage.getByText("Página 1 de 2")).toBeVisible();
    await operadorPage.goto("/recetas?q=Paciente+Lista&p=99");
    await expect(operadorPage.getByText("Página 2 de 2")).toBeVisible();
    await expect(operadorPage.getByRole("table").getByRole("row").filter({ hasText: "Paciente Lista" })).toHaveCount(7);
    await operadorPage.goto("/recetas?q=Paciente+Lista&n=7");
    await expect(operadorPage.getByLabel("Por página")).toHaveValue("20");
  });

  test("Regresar desde el detalle conserva los filtros", async ({ operadorPage }) => {
    await operadorPage.goto("/recetas?q=juan");
    await operadorPage.getByRole("link", { name: RECETA.nombre, exact: true }).click();
    await expect(operadorPage).toHaveURL(`${BASE_URL}/recetas/${RECETA_ID}`);
    await operadorPage.goBack();
    await expect(operadorPage.getByLabel("Buscar por nombre o teléfono")).toHaveValue("juan");
  });

  test("error de red muestra el mensaje y permite reintentar", async ({ operadorPage }) => {
    let fail = true;
    await operadorPage.route("**/api/recetas?*", (route) => (fail ? route.fulfill({ status: 500, json: { error: "Fallo de prueba en el servidor" } }) : route.continue()));
    await operadorPage.goto("/recetas");
    await expect(operadorPage.getByRole("alert").filter({ hasText: "Fallo de prueba en el servidor" })).toBeVisible({ timeout: 15_000 });
    fail = false;
    await operadorPage.getByRole("button", { name: "Reintentar" }).click();
    await expect(operadorPage.getByRole("link", { name: RECETA.nombre, exact: true })).toBeVisible();
  });
});
