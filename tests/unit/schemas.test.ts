import { describe, expect, it } from "vitest";
import { loginSchema } from "@/schemas/auth";
import {
  eje,
  emptyReceta,
  fecha,
  formatFecha,
  graduacion,
  isCalendarDate,
  recetaListQuerySchema,
  recetaSchema,
  todayISO,
} from "@/schemas/receta";
import { settingsSchema } from "@/schemas/settings";
import { createUserSchema, password, resetPasswordSchema, updateUserSchema } from "@/schemas/usuario";
import { defaultSettingsDoc } from "@/lib/settings-defaults";

const firstMessage = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues[0]?.message;

describe("graduación (ESF, CYL, ADD)", () => {
  it.each([
    ["-1.25", "-1.25"],
    ["+0.50", "+0.50"],
    ["2", "2"],
    ["-10.75", "-10.75"],
    ["-1,50", "-1.50"],
    [" +0.25 ", "+0.25"],
    ["pl", "PL"],
    ["Neutro", "NEUTRO"],
    ["", ""],
  ])("acepta %j y normaliza a %j", (input, expected) => {
    expect(graduacion.parse(input)).toBe(expected);
  });

  it.each(["abc", "1.255", "--1", "+-1", "100", "1.", ".5", "1.2.3", "-1.25x"])("rechaza %j con mensaje claro", (input) => {
    const r = graduacion.safeParse(input);
    expect(r.success).toBe(false);
    expect(firstMessage(r)).toBe("Usa un valor como -1.25 o +0.50");
  });

  it("rechaza más de 8 caracteres", () => {
    expect(firstMessage(graduacion.safeParse("+12.50000"))).toBe("Máximo 8 caracteres");
  });
});

describe("eje 0–180", () => {
  it.each([
    ["0", "0"],
    ["90", "90"],
    ["180", "180"],
    ["175°", "175"],
    ["", ""],
  ])("acepta %j", (input, expected) => {
    expect(eje.parse(input)).toBe(expected);
  });

  it.each(["181", "-1", "200", "1.5", "abc", "1800"])("rechaza %j", (input) => {
    const r = eje.safeParse(input);
    expect(r.success).toBe(false);
    expect(firstMessage(r)).toBe("Eje entre 0 y 180");
  });
});

describe("fecha", () => {
  it.each(["2026-01-15", "2024-02-29", "2026-12-31"])("acepta la fecha real %s", (v) => {
    expect(fecha.parse(v)).toBe(v);
    expect(isCalendarDate(v)).toBe(true);
  });

  it.each(["2026-02-30", "2025-02-29", "2026-13-01", "2026-00-10", "2026-04-31", "15/01/2026", "2026-1-5", "", "1800-01-01"])(
    "rechaza %j (fecha imposible o mal formada)",
    (v) => {
      expect(fecha.safeParse(v).success).toBe(false);
    },
  );

  it("formatea a dd/mm/aaaa y deja intacto lo que no es ISO", () => {
    expect(formatFecha("2026-01-15")).toBe("15/01/2026");
    expect(formatFecha("x")).toBe("x");
  });

  it("todayISO usa la fecha local", () => {
    expect(todayISO(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});

describe("recetaSchema", () => {
  const valid = () => emptyReceta({ fecha: "2026-01-15", nombre: "Ana" });

  it("acepta una receta mínima y conserva la estructura anidada", () => {
    const out = recetaSchema.parse(valid());
    expect(out.rx.od).toEqual({ esf: "", cyl: "", eje: "", add: "" });
    expect(out.queratometrias.oi).toEqual({ valor: "", ac: "" });
  });

  it("exige el nombre (sólo espacios no cuenta)", () => {
    const r = recetaSchema.safeParse({ ...valid(), nombre: "   " });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ path: ["nombre"], message: "Escribe el nombre del paciente" });
  });

  it("reporta la ruta completa de un error anidado", () => {
    const base = valid();
    const r = recetaSchema.safeParse({ ...base, rx: { ...base.rx, od: { ...base.rx.od, eje: "200" } } });
    expect(r.error?.issues.map((i) => i.path.join("."))).toEqual(["rx.od.eje"]);
  });

  it("sanea texto libre: quita < > y caracteres de control", () => {
    const out = recetaSchema.parse({ ...valid(), nombre: "<script>Ana</script>\u0000", observaciones: "a\u202Eb<img>" });
    expect(out.nombre).toBe("scriptAna/script");
    expect(out.observaciones).toBe("abimg");
  });

  it.each([
    ["teléfono con letras", { tel: "618-ABC" }, "tel"],
    ["edad 121", { edad: "121" }, "edad"],
    ["edad no numérica", { edad: "diez" }, "edad"],
    ["fecha imposible", { fecha: "2026-02-30" }, "fecha"],
    ["observaciones de 601", { observaciones: "x".repeat(601) }, "observaciones"],
  ])("rechaza %s", (_label, patch, path) => {
    const r = recetaSchema.safeParse({ ...valid(), ...patch });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path.join(".")).toBe(path);
  });

  it("rechaza objetos en lugar de texto (inyección NoSQL)", () => {
    expect(recetaSchema.safeParse({ ...valid(), nombre: { $gt: "" } }).success).toBe(false);
  });

  it("ignora claves desconocidas (no llegan a la base)", () => {
    const out = recetaSchema.parse({ ...valid(), createdBy: "x", role: "admin" } as never);
    expect(out).not.toHaveProperty("createdBy");
    expect(out).not.toHaveProperty("role");
  });

  it("la validación de micas contra el catálogo NO está en el schema (vive en la API)", () => {
    expect(recetaSchema.parse({ ...valid(), micas: "INVENTADA" }).micas).toBe("INVENTADA");
  });
});

describe("filtros del historial", () => {
  it("aplica valores por defecto", () => {
    expect(recetaListQuerySchema.parse({})).toEqual({ search: "", from: "", to: "", page: 1, pageSize: 20 });
  });
  it.each([{ page: "0" }, { page: "1.5" }, { pageSize: "4" }, { pageSize: "101" }, { from: "2026-02-30" }])("rechaza %j", (q) => {
    expect(recetaListQuerySchema.safeParse(q).success).toBe(false);
  });
  it("convierte números de la URL", () => {
    expect(recetaListQuerySchema.parse({ page: "3", pageSize: "50" })).toMatchObject({ page: 3, pageSize: 50 });
  });
});

describe("usuarios y login", () => {
  it.each([
    ["corta", "abc12", "Mínimo 8 caracteres"],
    ["sin números", "abcdefgh", "Incluye letras y números"],
    ["sin letras", "12345678", "Incluye letras y números"],
    ["73 caracteres", `a1${"x".repeat(71)}`, "Máximo 72 caracteres"],
    ["más de 72 bytes por acentos", `a1${"ñ".repeat(40)}`, "Máximo 72 bytes (los acentos cuentan doble)"],
  ])("contraseña %s se rechaza", (_l, value, message) => {
    expect(firstMessage(password.safeParse(value))).toBe(message);
  });

  it("acepta una contraseña de exactamente 72 bytes", () => {
    expect(password.safeParse(`a1${"x".repeat(70)}`).success).toBe(true);
  });

  it("normaliza el usuario a minúsculas y valida caracteres", () => {
    const ok = createUserSchema.parse({ name: "Ana", username: "  Ana.Lopez@Optica ", password: "Segura123", role: "operador" });
    expect(ok.username).toBe("ana.lopez@optica");
    expect(createUserSchema.safeParse({ name: "Ana", username: "ana lopez", password: "Segura123", role: "operador" }).success).toBe(false);
    expect(createUserSchema.safeParse({ name: "Ana", username: "ana", password: "Segura123", role: "root" }).success).toBe(false);
  });

  it("actualizar exige al menos un cambio", () => {
    expect(updateUserSchema.safeParse({}).success).toBe(false);
    expect(updateUserSchema.parse({ active: false })).toEqual({ active: false });
  });

  it("reset de contraseña usa la misma política", () => {
    expect(resetPasswordSchema.safeParse({ password: "corta1" }).success).toBe(false);
  });

  it("login normaliza el usuario y exige ambos campos", () => {
    expect(loginSchema.parse({ username: " ADMIN ", password: "x" }).username).toBe("admin");
    expect(loginSchema.safeParse({ username: "", password: "" }).error?.issues).toHaveLength(2);
  });
});

describe("settingsSchema", () => {
  const base = () => {
    const d = defaultSettingsDoc();
    return {
      brand: { name: d.brand.name, tagline: "", wordmarkFont: d.brand.wordmarkFont, useWordmark: false },
      colors: { ...d.colors },
      professional: { ...d.professional },
      micasOptions: [...d.micasOptions],
      printFooter: "",
      printMode: "color" as const,
    };
  };

  it("acepta los valores por defecto y normaliza hex", () => {
    const out = settingsSchema.parse({ ...base(), colors: { ...base().colors, primary: "#abc" } });
    expect(out.colors.primary).toBe("#AABBCC");
  });

  it.each(["red", "#12345", "#GGGGGG", "url(x)", "#000;}body{display:none"])("rechaza el color %j", (color) => {
    const r = settingsSchema.safeParse({ ...base(), colors: { ...base().colors, primary: color } });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path.join(".")).toBe("colors.primary");
  });

  it("rechaza micas repetidas (sin distinguir mayúsculas), vacías o más de 12", () => {
    expect(settingsSchema.safeParse({ ...base(), micasOptions: ["A", "a"] }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base(), micasOptions: ["A", " "] }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base(), micasOptions: [] }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base(), micasOptions: Array.from({ length: 13 }, (_, i) => `M${i}`) }).success).toBe(false);
  });

  it("rechaza fuente y modo de impresión desconocidos", () => {
    expect(settingsSchema.safeParse({ ...base(), printMode: "sepia" }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...base(), brand: { ...base().brand, wordmarkFont: "comic-sans" } }).success).toBe(false);
  });
});
