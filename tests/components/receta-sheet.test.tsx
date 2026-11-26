import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { RecetaSheet } from "@/components/receta/RecetaSheet";
import type { SheetBinder } from "@/components/receta/sheet-context";
import { getPath } from "@/components/receta/sheet-context";
import { resolveBrand } from "@/lib/brand";
import type { Brand } from "@/lib/brand-types";
import { emptyReceta, type RecetaInput } from "@/schemas/receta";

const brand: Brand = {
  ...resolveBrand(null),
  name: "Óptica Prueba",
  professional: { name: "Ana Méndez", title: "Dra.", cedula: "998877", address: "Calle 1", phone: "618 000 0000", city: "Durango, Dgo." },
  micasOptions: ["MONOF BLANCO", "BIF FT BLANCO", "PROGRESIVO"],
  printFooter: "Horario 9 a 19",
  tagline: "",
};

const values = emptyReceta({
  fecha: "2026-01-15",
  nombre: "Juan Pérez",
  tel: "618 811 62 25",
  rx: { od: { esf: "-1.25", cyl: "-0.50", eje: "180", add: "+2.00" }, oi: { esf: "-1.50", cyl: "", eje: "", add: "" } },
  micas: "BIF FT BLANCO",
  edad: "58",
  otros: "Cirugía 2019",
  reviso: "Lic. Opt.",
});

describe("RecetaSheet en modo lectura", () => {
  it("muestra cabecera con los datos de la marca y el título del formato", () => {
    render(<RecetaSheet mode="readonly" brand={brand} values={values} />);
    const front = screen.getByRole("region", { name: "Frente del examen" });
    expect(within(front).getByText("Óptica Prueba")).toBeInTheDocument();
    expect(within(front).getByText(/Dra\. Ana Méndez/)).toBeInTheDocument();
    expect(within(front).getByText(/Calle 1.*TEL\. 618 000 0000/)).toBeInTheDocument();
    expect(within(front).getByText("Céd. Prof. 998877")).toBeInTheDocument();
    expect(within(front).getByRole("heading", { name: "Examen de la vista" })).toBeInTheDocument();
    expect(within(front).getByText(/Observaciones/)).toBeInTheDocument();
  });

  it("muestra los valores capturados y la fecha en dd/mm/aaaa", () => {
    render(<RecetaSheet mode="readonly" brand={brand} values={values} />);
    for (const text of ["15/01/2026", "Juan Pérez", "618 811 62 25", "-1.25", "-0.50", "180", "+2.00", "-1.50", "58", "Cirugía 2019", "Lic. Opt."]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
  });

  it("tabla Rx con filas OD/OI y columnas ESF, CYL, EJE, ADD.", () => {
    render(<RecetaSheet mode="readonly" brand={brand} values={values} />);
    const table = screen.getByRole("table", { name: "Graduación (Rx)" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Rx", "ESF", "CYL", "EJE", "ADD."]);
    expect(within(table).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["OD", "OI"]);
  });

  it("marca la mica seleccionada y muestra las del catálogo en orden", () => {
    render(<RecetaSheet mode="readonly" brand={brand} values={values} />);
    const fieldset = screen.getByRole("group", { name: "Micas" });
    const items = within(fieldset).getAllByRole("listitem");
    expect(items.map((li) => li.textContent?.replace(" (seleccionada)", ""))).toEqual(["MONOF BLANCO", "BIF FT BLANCO", "PROGRESIVO"]);
    expect(items[1]).toHaveAttribute("data-checked", "true");
    expect(items[0]).not.toHaveAttribute("data-checked");
  });

  it("una mica que ya no está en el catálogo se sigue mostrando como seleccionada", () => {
    render(<RecetaSheet mode="readonly" brand={brand} values={{ ...values, micas: "MICA ANTIGUA" }} />);
    const extra = screen.getByText("MICA ANTIGUA").closest("li")!;
    expect(extra).toHaveAttribute("data-checked", "true");
    expect(extra).toHaveClass("rs-mica-extra");
  });

  it("reverso con observaciones y pie configurable", () => {
    render(<RecetaSheet mode="readonly" brand={brand} values={values} sides="back" />);
    expect(screen.queryByRole("region", { name: "Frente del examen" })).not.toBeInTheDocument();
    const back = screen.getByRole("region", { name: "Reverso del examen" });
    for (const label of ["Hipertenso (A)", "Diabético (A)", "Algunos otros", "Edad", "Ocupación", "Revisó:"]) {
      expect(within(back).getByText(label)).toBeInTheDocument();
    }
    expect(within(back).getByText("Horario 9 a 19")).toBeInTheDocument();
  });

  it("sides controla qué caras se renderizan", () => {
    const { rerender, container } = render(<RecetaSheet mode="print" brand={brand} values={values} sides="both" />);
    expect(container.querySelectorAll(".rs-page")).toHaveLength(2);
    rerender(<RecetaSheet mode="print" brand={brand} values={values} sides="front" />);
    expect(container.querySelectorAll(".rs-page")).toHaveLength(1);
    expect(container.querySelector(".rs-front")).not.toBeNull();
  });

  it("usa el logo subido o el logotipo textual según la marca", () => {
    const { rerender } = render(<RecetaSheet mode="readonly" brand={{ ...brand, logoUrl: "/api/brand/logo?v=abc", useWordmark: false }} values={values} />);
    expect(screen.getByRole("img", { name: "Óptica Prueba" })).toHaveAttribute("src", "/api/brand/logo?v=abc");
    rerender(<RecetaSheet mode="readonly" brand={{ ...brand, logoUrl: "/api/brand/logo?v=abc", useWordmark: true }} values={values} />);
    expect(screen.queryByRole("img", { name: "Óptica Prueba" })).not.toBeInTheDocument();
  });

  it("escapa texto malicioso (no se interpreta como HTML)", () => {
    const { container } = render(<RecetaSheet mode="readonly" brand={brand} values={{ ...values, nombre: "<img src=x onerror=alert(1)>" }} />);
    expect(container.querySelector("img[src=x]")).toBeNull();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
  });
});

/** Binder mínimo con estado y errores, equivalente al que provee TanStack Form en RecetaForm. */
function EditableSheet({ errors = {}, initial = values }: { errors?: Record<string, string>; initial?: RecetaInput }) {
  const [state, setState] = useState<Record<string, unknown>>(structuredClone(initial) as unknown as Record<string, unknown>);
  const bind: SheetBinder = (name, renderField): ReactNode =>
    renderField({
      value: getPath(state, name),
      error: errors[name],
      onChange: (v) =>
        setState((prev) => {
          const next = structuredClone(prev);
          const keys = name.split(".");
          let o = next as Record<string, unknown>;
          for (const k of keys.slice(0, -1)) o = o[k] as Record<string, unknown>;
          o[keys.at(-1)!] = v;
          return next;
        }),
    });
  return (
    <>
      <RecetaSheet mode="edit" brand={brand} bind={bind} />
      <output data-testid="state">{JSON.stringify(state)}</output>
    </>
  );
}

describe("RecetaSheet en modo edición", () => {
  it("cada campo tiene etiqueta accesible y escribe en la ruta correcta", async () => {
    const user = userEvent.setup();
    render(<EditableSheet initial={emptyReceta({ fecha: "2026-01-15" })} />);
    await user.type(screen.getByLabelText("Nombre"), "Ana");
    await user.type(screen.getByLabelText("Esfera, ojo derecho"), "-2.00");
    await user.type(screen.getByLabelText("Eje, ojo izquierdo"), "90");
    await user.type(screen.getByLabelText("AV C/C, ojo izquierdo"), "20/20");
    await user.type(screen.getByLabelText("Queratometría AC, ojo derecho"), "44");
    await user.type(screen.getByLabelText("Diabético (A)"), "No");
    const state = JSON.parse(screen.getByTestId("state").textContent!);
    expect(state.nombre).toBe("Ana");
    expect(state.rx.od.esf).toBe("-2.00");
    expect(state.rx.oi.eje).toBe("90");
    expect(state.avCC.oi).toBe("20/20");
    expect(state.queratometrias.od.ac).toBe("44");
    expect(state.diabetico).toBe("No");
  });

  it("micas funciona como radio y se puede desmarcar con un segundo clic", async () => {
    const user = userEvent.setup();
    render(<EditableSheet initial={emptyReceta({ fecha: "2026-01-15" })} />);
    const progresivo = screen.getByRole("radio", { name: "PROGRESIVO" });
    await user.click(progresivo);
    expect(progresivo).toBeChecked();
    expect(JSON.parse(screen.getByTestId("state").textContent!).micas).toBe("PROGRESIVO");
    await user.click(screen.getByRole("radio", { name: "MONOF BLANCO" }));
    expect(progresivo).not.toBeChecked();
    await user.click(screen.getByRole("radio", { name: "MONOF BLANCO" }));
    expect(JSON.parse(screen.getByTestId("state").textContent!).micas).toBe("");
  });

  it("muestra el error en la línea del campo, con aria-invalid y aria-describedby", () => {
    render(<EditableSheet errors={{ "rx.od.eje": "Eje entre 0 y 180", nombre: "Escribe el nombre del paciente" }} />);
    const eje = screen.getByLabelText("Eje, ojo derecho");
    expect(eje).toHaveAttribute("aria-invalid", "true");
    expect(eje).toHaveAccessibleDescription("Eje entre 0 y 180");
    expect(eje.closest(".rs-fill")).toHaveAttribute("data-invalid", "true");
    expect(screen.getByLabelText("Nombre")).toHaveAccessibleDescription("Escribe el nombre del paciente");
    expect(screen.getAllByRole("alert").map((a) => a.textContent)).toEqual(expect.arrayContaining(["Eje entre 0 y 180", "Escribe el nombre del paciente"]));
    expect(screen.getByLabelText("Esfera, ojo derecho")).not.toHaveAttribute("aria-invalid");
  });

  it("la fecha usa un selector de fecha y los campos numéricos el teclado adecuado", () => {
    render(<EditableSheet />);
    expect(screen.getByLabelText("Fecha:")).toHaveAttribute("type", "date");
    expect(screen.getByLabelText("Eje, ojo derecho")).toHaveAttribute("inputmode", "numeric");
    expect(screen.getByLabelText("Esfera, ojo derecho")).toHaveAttribute("inputmode", "decimal");
    expect(screen.getByLabelText("Edad")).toHaveAttribute("maxlength", "3");
  });
});
