import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveDialog } from "@/components/receta/SaveDialog";
import { errorMessage, FormAlert } from "@/components/ui/form";
import { generatePassword } from "@/components/usuarios/PasswordField";
import { UserForm } from "@/components/usuarios/UserForm";
import { password } from "@/schemas/usuario";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/recetas/nueva",
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => push.mockClear());

describe("SaveDialog (después de guardar)", () => {
  const setup = (mode: "create" | "update" = "create") => {
    const onNew = vi.fn();
    const onView = vi.fn();
    render(<SaveDialog open recetaId="abc123" mode={mode} onNew={onNew} onView={onView} />);
    return { onNew, onView };
  };

  it("muestra las tres acciones con el foco en Imprimir examen", () => {
    setup();
    const dialog = screen.getByRole("dialog", { name: "Receta guardada" });
    expect(dialog).toHaveAttribute("open");
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Imprimir examen", "Ver receta", "Nueva receta"]);
    expect(screen.getByRole("button", { name: "Imprimir examen" })).toHaveFocus();
  });

  it("Imprimir examen abre la ruta de impresión que regresa al detalle", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Imprimir examen" }));
    expect(push).toHaveBeenCalledWith("/recetas/abc123/imprimir?from=%2Frecetas%2Fabc123");
  });

  it("Ver receta abre el detalle y Nueva receta limpia el formulario", async () => {
    const { onNew } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Ver receta" }));
    expect(push).toHaveBeenCalledWith("/recetas/abc123");
    await userEvent.click(screen.getByRole("button", { name: "Nueva receta" }));
    expect(onNew).toHaveBeenCalledOnce();
  });

  it("Esc equivale a Ver receta", () => {
    setup();
    screen.getByRole("dialog").dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(push).toHaveBeenCalledWith("/recetas/abc123");
  });

  it("en edición dice Cambios guardados y Ver receta vuelve a la vista", async () => {
    const { onView } = setup("update");
    expect(screen.getByRole("dialog", { name: "Cambios guardados" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ver receta" }));
    expect(onView).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Nueva receta" }));
    expect(push).toHaveBeenCalledWith("/recetas/nueva");
  });
});

describe("utilidades de formularios", () => {
  it("errorMessage normaliza errores de TanStack Form / Standard Schema", () => {
    expect(errorMessage(undefined)).toBeUndefined();
    expect(errorMessage([undefined, "Texto"])).toBe("Texto");
    expect(errorMessage([{ message: "Desde issue" }])).toBe("Desde issue");
    expect(errorMessage([[{ message: "Anidado" }]])).toBe("Anidado");
  });

  it("FormAlert usa role alert para errores y status para éxito", () => {
    const { rerender } = render(<FormAlert message="Falló" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Falló");
    rerender(<FormAlert message="Listo" tone="success" />);
    expect(screen.getByRole("status")).toHaveTextContent("Listo");
    rerender(<FormAlert message={null} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("las contraseñas generadas cumplen siempre la política", () => {
    for (let i = 0; i < 200; i++) expect(password.safeParse(generatePassword()).success).toBe(true);
  });
});

describe("UserForm", () => {
  const fetchMock = vi.fn();
  beforeEach(() => vi.stubGlobal("fetch", fetchMock));
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  const wrap = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

  it("valida en el cliente antes de llamar a la API", async () => {
    wrap(<UserForm onDone={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Crear usuario" }));
    expect(await screen.findByText("Escribe el nombre")).toBeInTheDocument();
    expect(screen.getByText("Mínimo 3 caracteres")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("muestra en su campo los errores que devuelve el servidor (usuario y contraseña)", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: "Revisa", fieldErrors: { username: "Ese usuario ya existe. Elige otro.", password: "Contraseña comprometida" } }), { status: 409 }),
    );
    wrap(<UserForm onDone={vi.fn()} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Nombre completo"), "Laura");
    await userEvent.type(screen.getByLabelText("Usuario o correo"), "laura");
    await userEvent.type(screen.getByLabelText("Contraseña inicial"), "Operadora2026");
    await userEvent.click(screen.getByRole("button", { name: "Crear usuario" }));
    expect(await screen.findByText("Ese usuario ya existe. Elige otro.")).toBeInTheDocument();
    expect(screen.getByText("Contraseña comprometida")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/usuarios");
    expect(JSON.parse(init.body)).toEqual({ name: "Laura", username: "laura", password: "Operadora2026", role: "operador" });
  });

  it("al crear con éxito avisa al padre con el usuario creado", async () => {
    const onDone = vi.fn();
    const created = { id: "1", name: "Laura", username: "laura", role: "admin", active: true, createdAt: "" };
    fetchMock.mockResolvedValue(new Response(JSON.stringify(created), { status: 201 }));
    wrap(<UserForm onDone={onDone} onCancel={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Nombre completo"), "Laura");
    await userEvent.type(screen.getByLabelText("Usuario o correo"), "laura");
    await userEvent.click(screen.getByRole("button", { name: "Generar" }));
    await userEvent.click(screen.getByRole("radio", { name: /Administrador/ }));
    await userEvent.click(screen.getByRole("button", { name: "Crear usuario" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith(created));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).role).toBe("admin");
  });
});
