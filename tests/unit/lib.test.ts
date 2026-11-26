import { describe, expect, it } from "vitest";
import { brandConfig, SAMPLE_THEMES } from "@/brand.config";
import { SESSION_TTL_SECONDS, sessionCookieOptions, signSession, verifySession } from "@/lib/auth/jwt";
import { resolveBrand } from "@/lib/brand";
import { accentInsensitive, clientIp, escapeRegex, fieldErrors } from "@/lib/http";
import { pageFromParam } from "@/lib/pagination";
import { can, PAGE_PERMISSIONS } from "@/lib/permissions";
import { safeInternalPath } from "@/lib/safe-path";
import { validateLogo } from "@/lib/settings-service";
import { contrastChecks, contrastRatio, ensureContrast, isHex, mutedColor, normalizeHex, sanitizeColors, themeCss, themeVariables } from "@/lib/theme";
import { wordmarkScale } from "@/lib/wordmark";
import { recetaSchema } from "@/schemas/receta";
import { NextRequest } from "next/server";
import { SignJWT } from "jose";
import { makePng, SAFE_SVG, WEBP_1PX } from "../helpers/images";

describe("permisos por rol", () => {
  const matrix = {
    "receta:create": [true, true],
    "receta:read": [true, true],
    "receta:print": [true, true],
    "receta:update": [true, false],
    "receta:delete": [true, false],
    "usuarios:manage": [true, false],
    "settings:manage": [true, false],
  } as const;
  it.each(Object.entries(matrix))("%s → admin %s / operador", (perm, [admin, operador]) => {
    expect(can("admin", perm as keyof typeof matrix)).toBe(admin);
    expect(can("operador", perm as keyof typeof matrix)).toBe(operador);
    expect(can(null, perm as keyof typeof matrix)).toBe(false);
  });
  it("las páginas restringidas son /usuarios y /configuracion", () => {
    expect(PAGE_PERMISSIONS.map((p) => p.prefix)).toEqual(["/usuarios", "/configuracion"]);
  });
});

describe("tema y contraste", () => {
  it("valida y normaliza hex", () => {
    expect(isHex("#1e3270")).toBe(true);
    expect(isHex("#123")).toBe(true);
    expect(isHex("1E3270")).toBe(false);
    expect(isHex("#1E3270;")).toBe(false);
    expect(normalizeHex("#abc")).toBe("#AABBCC");
  });

  it("calcula el contraste WCAG", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });

  it("ensureContrast oscurece o aclara hasta el mínimo", () => {
    const light = ensureContrast("#E2A65B", "#FFFFFF", 4.5);
    expect(contrastRatio(light, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    const dark = ensureContrast("#333333", "#000000", 4.5);
    expect(contrastRatio(dark, "#000000")).toBeGreaterThanOrEqual(4.5);
    expect(ensureContrast("#000000", "#FFFFFF")).toBe("#000000");
  });

  it("sanitizeColors descarta valores que no son hex (no se inyecta CSS arbitrario)", () => {
    const out = sanitizeColors({ primary: "red;}body{display:none", accent: "#abc" }, brandConfig.colors);
    expect(out.primary).toBe(brandConfig.colors.primary);
    expect(out.accent).toBe("#AABBCC");
  });

  it.each(Object.entries(SAMPLE_THEMES))("tema %s: todos los pares cumplen WCAG AA, incluido el texto secundario", (_k, theme) => {
    const failing = contrastChecks(theme.colors).filter((c) => !c.ok);
    expect(failing).toEqual([]);
    const muted = mutedColor(theme.colors);
    expect(contrastRatio(muted, theme.colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(muted, theme.colors.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("detecta combinaciones con contraste insuficiente", () => {
    const bad = { ...brandConfig.colors, primary: "#C9D3E6" };
    const ids = contrastChecks(bad).filter((c) => !c.ok).map((c) => c.id);
    expect(ids).toContain("primary-surface");
    expect(ids).toContain("primaryfg-primary");
  });

  it("impresión: color garantiza contraste sobre papel blanco y mono usa tinta negra", () => {
    const tabaco = SAMPLE_THEMES.tabaco.colors;
    const color = themeVariables(tabaco, "color");
    expect(contrastRatio(color["--brand-print-primary"], "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(color["--brand-print-ink"], "#FFFFFF")).toBeGreaterThanOrEqual(7);
    expect(color["--brand-scheme"]).toBe("dark");
    const mono = themeVariables(tabaco, "mono");
    expect(mono["--brand-print-primary"]).toBe("#000000");
    expect(mono["--brand-print-ink"]).toBe("#000000");
  });

  it("themeCss sólo contiene declaraciones de variables y color-scheme", () => {
    const css = themeCss(brandConfig.colors, "color");
    expect(css.startsWith(":root{")).toBe(true);
    expect(css).toMatch(/color-scheme:light;}$/);
    expect(css).not.toMatch(/[<>]/);
  });
});

describe("rutas internas seguras (open redirect)", () => {
  it.each([
    ["/recetas/abc?x=1#y", "/recetas/abc?x=1#y"],
    ["/configuracion", "/configuracion"],
  ])("permite %s", (input, expected) => {
    expect(safeInternalPath(input, "/recetas")).toBe(expected);
  });
  it.each([null, "", "recetas", "//evil.com", "/\\evil.com", "https://evil.com", "/\tevil", "javascript:alert(1)", "\\\\evil.com"])(
    "rechaza %j",
    (input) => {
      expect(safeInternalPath(input, "/recetas")).toBe("/recetas");
    },
  );
  it("una barra invertida codificada queda como ruta interna, nunca otro dominio", () => {
    expect(safeInternalPath("/%5Cevil.com/..", "/recetas")).toBe("/");
    expect(safeInternalPath("/%5Cevil.com", "/recetas")).toBe("/%5Cevil.com");
  });

  it("bloquea rutas indicadas", () => {
    expect(safeInternalPath("/login?next=/x", "/recetas", ["/login"])).toBe("/recetas");
    expect(safeInternalPath("/api/usuarios", "/recetas", ["/api"])).toBe("/recetas");
  });
});

describe("utilidades HTTP", () => {
  it("búsqueda insensible a acentos y con regex escapada", () => {
    const re = new RegExp(accentInsensitive("garcia"), "i");
    expect(re.test("García")).toBe(true);
    expect(re.test("GARCÍA")).toBe(true);
    expect(new RegExp(accentInsensitive("a.b")).test("axb")).toBe(false);
    expect(escapeRegex("(a)*")).toBe("\\(a\\)\\*");
  });
  it("fieldErrors arma rutas con punto y conserva el primer error", () => {
    const r = recetaSchema.safeParse({});
    expect(r.success).toBe(false);
    const errors = fieldErrors(r.error!);
    expect(errors).toHaveProperty("nombre");
    expect(errors).toHaveProperty("rx");
  });
  it("clientIp toma el primer x-forwarded-for", () => {
    const req = new NextRequest("http://x/", { headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" } });
    expect(clientIp(req)).toBe("1.2.3.4");
    expect(clientIp(new NextRequest("http://x/"))).toBe("unknown");
  });
  it("pageFromParam sanea la página de la URL", () => {
    expect(pageFromParam("3")).toBe(3);
    expect(pageFromParam(null)).toBe(1);
    for (const bad of ["1.5", "0", "-2", "abc", "10001"]) expect(pageFromParam(bad)).toBe(1);
  });
  it("wordmarkScale reduce nombres largos sin bajar de 0.5", () => {
    expect(wordmarkScale("Corta")).toBe(1);
    expect(wordmarkScale("Ópticas Central Durango Norte")).toBeLessThan(1);
    expect(wordmarkScale("x".repeat(200))).toBe(0.5);
  });
});

describe("JWT de sesión", () => {
  const payload = { sub: "6650f0f0f0f0f0f0f0f0f0f0", name: "Ana", username: "ana", role: "admin" as const, tv: 3 };

  it("firma y verifica, incluida la versión de sesión", async () => {
    const token = await signSession(payload);
    expect(await verifySession(token)).toMatchObject(payload);
  });

  it("rechaza token alterado, otro secreto, alg none, rol inválido y expirado", async () => {
    const token = await signSession(payload);
    const [h, p, s] = token.split(".");
    const tampered = `${h}.${Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), role: "admin", sub: "x" })).toString("base64url")}.${s}`;
    expect(await verifySession(tampered)).toBeNull();

    const other = await new SignJWT({ role: "admin" }).setProtectedHeader({ alg: "HS256" }).setSubject("a").setExpirationTime("1h").sign(new TextEncoder().encode("otro-secreto-de-al-menos-treinta-y-dos-chars"));
    expect(await verifySession(other)).toBeNull();

    const none = `${Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url")}.${p}.`;
    expect(await verifySession(none)).toBeNull();

    const secret = new TextEncoder().encode(process.env.SESSION_SECRET);
    const badRole = await new SignJWT({ role: "root" }).setProtectedHeader({ alg: "HS256" }).setSubject("a").setExpirationTime("1h").sign(secret);
    expect(await verifySession(badRole)).toBeNull();

    const expired = await new SignJWT({ role: "admin" }).setProtectedHeader({ alg: "HS256" }).setSubject("a").setIssuedAt(1).setExpirationTime(2).sign(secret);
    expect(await verifySession(expired)).toBeNull();
    expect(await verifySession(undefined)).toBeNull();
  });

  it("opciones de cookie: httpOnly, sameSite lax, path / y 8 h", () => {
    expect(sessionCookieOptions()).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_TTL_SECONDS });
    expect(SESSION_TTL_SECONDS).toBe(8 * 3600);
  });
});

describe("resolveBrand", () => {
  it("sin documento usa brand.config.ts", () => {
    const b = resolveBrand(null);
    expect(b.name).toBe(brandConfig.name);
    expect(b.micasOptions).toEqual(brandConfig.micasOptions);
    expect(b.useWordmark).toBe(true);
    expect(b.logoUrl).toBeNull();
  });

  it("aplica el documento, descarta colores inválidos y fuentes desconocidas", () => {
    const b = resolveBrand({
      brand: { name: "Óptica Luz", wordmarkFont: "comic" as never, logo: { data: "", mimeType: "image/png", hash: "abc123" } },
      colors: { primary: "#112233", accent: "nope" },
      micasOptions: [" A ", "", "B"],
      printMode: "mono",
    });
    expect(b.name).toBe("Óptica Luz");
    expect(b.colors.primary).toBe("#112233");
    expect(b.colors.accent).toBe(brandConfig.colors.accent);
    expect(b.wordmarkFont).toBe(brandConfig.wordmarkFont);
    expect(b.micasOptions).toEqual(["A", "B"]);
    expect(b.logoUrl).toBe("/api/brand/logo?v=abc123");
    expect(b.useWordmark).toBe(false);
    expect(b.printMode).toBe("mono");
  });

  it("los campos opcionales guardados vacíos se respetan (no vuelven al valor por defecto)", () => {
    const b = resolveBrand({ brand: { tagline: "" }, professional: { cedula: "" }, printFooter: "" });
    expect(b.tagline).toBe("");
    expect(b.professional.cedula).toBe("");
    expect(b.printFooter).toBe("");
  });

  it("los obligatorios vacíos sí vuelven al valor por defecto", () => {
    const b = resolveBrand({ brand: { name: "  " }, professional: { name: "" } });
    expect(b.name).toBe(brandConfig.name);
    expect(b.professional.name).toBe(brandConfig.professional.name);
  });
});

describe("validación del logo", () => {
  it("rechaza SVG con entidades XML externas (XXE)", () => {
    const svg = `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg">&x;</svg>`;
    const r = validateLogo(Buffer.from(svg), "image/svg+xml");
    expect(r.ok).toBe(false);
  });

  it("acepta PNG y WebP reales y devuelve hash estable", () => {
    const png = validateLogo(makePng(), "image/png");
    expect(png).toMatchObject({ ok: true, mimeType: "image/png" });
    expect(validateLogo(makePng(), "image/png")).toEqual(png);
    expect(validateLogo(WEBP_1PX, "image/webp")).toMatchObject({ ok: true, mimeType: "image/webp" });
  });

  it("acepta un SVG simple con referencias internas y lo sanea", () => {
    const r = validateLogo(Buffer.from(SAFE_SVG), "image/svg+xml");
    expect(r.ok).toBe(true);
    if (r.ok) expect(Buffer.from(r.data, "base64").toString()).toMatch(/^<svg/);
  });

  it.each([
    ["vacío", Buffer.alloc(0), "", "El archivo está vacío"],
    ["sólo la firma PNG (8 bytes)", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png", "Formato no permitido. Usa PNG, WebP o SVG."],
    ["PNG truncado", makePng().subarray(0, 40), "image/png", "Formato no permitido. Usa PNG, WebP o SVG."],
    ["PNG con CRC alterado", (() => { const b = Buffer.from(makePng()); b[20] ^= 0xff; return b; })(), "image/png", "Formato no permitido. Usa PNG, WebP o SVG."],
    ["WebP con tamaño RIFF falso", (() => { const b = Buffer.from(WEBP_1PX); b.writeUInt32LE(999, 4); return b; })(), "image/webp", "Formato no permitido. Usa PNG, WebP o SVG."],
    ["texto plano", Buffer.from("hola"), "text/plain", "Formato no permitido. Usa PNG, WebP o SVG."],
    ["JPEG", Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]), "image/jpeg", "Formato no permitido. Usa PNG, WebP o SVG."],
    ["SVG declarado como PNG", Buffer.from(SAFE_SVG), "image/png", "Formato no permitido. Usa PNG, WebP o SVG."],
    ["más de 1 MB", Buffer.alloc(1024 * 1024 + 1), "image/png", "El logo debe pesar 1 MB o menos"],
  ])("rechaza %s", (_l, buf, type, error) => {
    expect(validateLogo(buf, type)).toEqual({ ok: false, error });
  });

  const DANGER = "El SVG contiene scripts o enlaces externos. Exporta el logo como PNG o un SVG simple.";
  it.each([
    ["script", `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`],
    ["onload", `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>`],
    ["foreignObject", `<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><p>x</p></foreignObject></svg>`],
    ["javascript: en href", `<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>`],
    ["href externo con comillas", `<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/x.png"/></svg>`],
    ["href externo SIN comillas", `<svg xmlns="http://www.w3.org/2000/svg"><image href=https://evil.example/x.png /></svg>`],
    ["xlink:href externo", `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="https://evil.example/s.svg#a"/></svg>`],
    ["url() externa", `<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(https://evil.example/p)"/></svg>`],
    ["<style>", `<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(x)</style></svg>`],
  ])("rechaza SVG con %s", (_l, svg) => {
    expect(validateLogo(Buffer.from(svg), "image/svg+xml")).toEqual({ ok: false, error: DANGER });
  });
});
