import { revalidateTag } from "next/cache";
import { beforeEach, describe, expect, it } from "vitest";
import { GET as icon } from "@/app/api/brand/icon/route";
import { GET as logo } from "@/app/api/brand/logo/route";
import * as settings from "@/app/api/settings/route";
import * as settingsLogo from "@/app/api/settings/logo/route";
import * as settingsReset from "@/app/api/settings/reset/route";
import { brandConfig, SAMPLE_THEMES } from "@/brand.config";
import { getBrand } from "@/lib/brand";
import type { Brand } from "@/lib/brand-types";
import { Settings } from "@/models/Settings";
import { createUser, loginAs, seedSettings } from "../helpers/fixtures";
import { makeBigPng, makePng, SAFE_SVG, WEBP_1PX } from "../helpers/images";
import { json, makeRequest } from "../helpers/request";

let adminId: string;

beforeEach(async () => {
  await seedSettings();
  const admin = await createUser({ username: "admin", role: "admin" });
  adminId = String(admin._id);
  await loginAs(admin);
});

const body = (overrides: Record<string, unknown> = {}) => ({
  brand: { name: "Óptica Vista Clara", tagline: "Desde 1990", wordmarkFont: "allura", useWordmark: false },
  colors: { ...SAMPLE_THEMES.tabaco.colors },
  professional: { name: "Ana Sofía Méndez", title: "Dra.", cedula: "12345678", address: "Av. 20 de Noviembre 100", phone: "618 000 0000", city: "Durango, Dgo." },
  micasOptions: ["ORGANICO AR", "POLICARBONATO"],
  printFooter: "Lun a Sáb 9–19 h",
  printMode: "mono",
  ...overrides,
});
const put = (b: unknown) => settings.PUT(makeRequest("/api/settings", { method: "PUT", body: b }));
const upload = (file: File) => {
  const form = new FormData();
  form.append("file", file);
  return settingsLogo.POST(makeRequest("/api/settings/logo", { method: "POST", rawBody: form }));
};
const file = (buf: Buffer, name: string, type: string) => new File([new Uint8Array(buf)], name, { type });

describe("PUT /api/settings", () => {
  it("guarda toda la marca, invalida la caché y getBrand la refleja", async () => {
    const res = await put(body());
    expect(res.status).toBe(200);
    const brand = await json<Brand>(res);
    expect(brand).toMatchObject({
      name: "Óptica Vista Clara",
      tagline: "Desde 1990",
      wordmarkFont: "allura",
      colors: SAMPLE_THEMES.tabaco.colors,
      professional: { name: "Ana Sofía Méndez", title: "Dra.", cedula: "12345678" },
      micasOptions: ["ORGANICO AR", "POLICARBONATO"],
      printFooter: "Lun a Sáb 9–19 h",
      printMode: "mono",
    });
    expect(revalidateTag).toHaveBeenCalledWith("settings", { expire: 0 });
    expect(await getBrand()).toMatchObject({ name: "Óptica Vista Clara", printMode: "mono" });
    const doc = await Settings.findOne().lean();
    expect(String(doc!.updatedBy)).toBe(adminId);
  });

  it("permite vaciar lema, cédula y pie (no regresan al valor por defecto)", async () => {
    await put(body());
    const res = await put(body({ brand: { ...body().brand, tagline: "" }, professional: { ...body().professional, cedula: "" }, printFooter: "" }));
    expect(await json<Brand>(res)).toMatchObject({ tagline: "", professional: expect.objectContaining({ cedula: "" }), printFooter: "" });
  });

  it("rechaza colores no hex sin tocar la base ni invalidar la caché", async () => {
    const res = await put(body({ colors: { ...body().colors, primary: "red;}*{display:none" } }));
    expect(res.status).toBe(400);
    expect((await json<{ fieldErrors: Record<string, string> }>(res)).fieldErrors["colors.primary"]).toBe("Color hex inválido (ej. #1E3270)");
    expect(revalidateTag).not.toHaveBeenCalled();
    expect((await Settings.findOne().lean())!.brand.name).toBe(brandConfig.name);
  });

  it("acepta los 3 temas de ejemplo", async () => {
    for (const theme of Object.values(SAMPLE_THEMES)) {
      const res = await put(body({ colors: theme.colors }));
      expect(res.status).toBe(200);
      expect((await json<Brand>(res)).colors).toEqual(theme.colors);
    }
  });

  it("no guarda campos desconocidos (ej. logo o key) enviados en el cuerpo", async () => {
    await put({ ...body(), key: "otro", brand: { ...body().brand, logo: { data: "PHN2Zz4=", mimeType: "image/svg+xml", hash: "x" } } });
    const doc = await Settings.findOne().lean();
    expect(doc!.key).toBe("singleton");
    expect(doc!.brand.logo).toBeNull();
    expect(await Settings.countDocuments()).toBe(1);
  });
});

describe("GET /api/settings (pública)", () => {
  it("no expone datos del logo ni campos internos", async () => {
    await upload(file(makePng(), "logo.png", "image/png"));
    const res = await settings.GET();
    const text = await res.text();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(text).not.toMatch(/"data"|updatedBy|"_id"/);
    expect(JSON.parse(text).logoUrl).toMatch(/^\/api\/brand\/logo\?v=[a-f0-9]{16}$/);
  });
});

describe("logo", () => {
  it("sube un PNG, lo sirve con caché inmutable, ETag, 304, nosniff y CSP", async () => {
    const png = makePng(4, 4);
    const res = await upload(file(png, "logo.png", "image/png"));
    expect(res.status).toBe(200);
    const brand = await json<Brand>(res);
    expect(brand).toMatchObject({ hasUploadedLogo: true, useWordmark: false });
    const v = new URL(brand.logoUrl!, "http://x").searchParams.get("v")!;

    const served = await logo(makeRequest(`/api/brand/logo?v=${v}`));
    expect(served.status).toBe(200);
    expect(Buffer.from(await served.arrayBuffer()).equals(png)).toBe(true);
    expect(served.headers.get("content-type")).toBe("image/png");
    expect(served.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(served.headers.get("etag")).toBe(`"${v}"`);
    expect(served.headers.get("x-content-type-options")).toBe("nosniff");
    expect(served.headers.get("content-security-policy")).toContain("default-src 'none'");

    const stale = await logo(makeRequest("/api/brand/logo?v=viejo"));
    expect(stale.headers.get("cache-control")).toBe("public, max-age=60, must-revalidate");

    const notModified = await logo(makeRequest(`/api/brand/logo?v=${v}`, { headers: { "if-none-match": `"${v}"` } }));
    expect(notModified.status).toBe(304);
    expect(revalidateTag).toHaveBeenCalledWith("settings", { expire: 0 });
  });

  it("acepta WebP y SVG simple (sanitizado)", async () => {
    expect((await upload(file(WEBP_1PX, "l.webp", "image/webp"))).status).toBe(200);
    const res = await upload(file(Buffer.from(SAFE_SVG), "l.svg", "image/svg+xml"));
    expect(res.status).toBe(200);
    const served = await logo(makeRequest("/api/brand/logo"));
    expect(served.headers.get("content-type")).toBe("image/svg+xml");
    expect(await served.text()).not.toMatch(/<\?xml/);
  });

  it.each([
    ["texto con extensión .png", () => file(Buffer.from("no soy imagen"), "logo.png", "image/png"), 400, "Formato no permitido. Usa PNG, WebP o SVG."],
    ["sólo firma PNG", () => file(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "x.png", "image/png"), 400, "Formato no permitido. Usa PNG, WebP o SVG."],
    ["JPEG", () => file(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), "x.jpg", "image/jpeg"), 400, "Formato no permitido. Usa PNG, WebP o SVG."],
    ["SVG con script", () => file(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`), "x.svg", "image/svg+xml"), 400, "El SVG contiene scripts o enlaces externos. Exporta el logo como PNG o un SVG simple."],
    ["SVG con href externo sin comillas", () => file(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"><image href=https://evil.example/a.png /></svg>`), "x.svg", "image/svg+xml"), 400, "El SVG contiene scripts o enlaces externos. Exporta el logo como PNG o un SVG simple."],
    ["PNG de más de 1 MB", () => file(makeBigPng(), "big.png", "image/png"), 413, "El logo debe pesar 1 MB o menos"],
  ])("rechaza %s y no cambia el logo guardado", async (_l, make, status, error) => {
    const res = await upload(make());
    expect(res.status).toBe(status);
    expect((await res.json()).error).toBe(error);
    expect((await Settings.findOne().lean())!.brand.logo).toBeNull();
  });

  it("rechaza con 413 por content-length antes de leer el cuerpo", async () => {
    const res = await settingsLogo.POST(makeRequest("/api/settings/logo", { method: "POST", rawBody: "x", headers: { "content-length": String(3 * 1024 * 1024) } }));
    expect(res.status).toBe(413);
  });

  it("sin archivo → 400", async () => {
    const res = await settingsLogo.POST(makeRequest("/api/settings/logo", { method: "POST", rawBody: new FormData() }));
    expect(res.status).toBe(400);
  });

  it("quitar el logo vuelve al logotipo textual y /api/brand/logo da 404", async () => {
    await upload(file(makePng(), "logo.png", "image/png"));
    const res = await settingsLogo.DELETE();
    expect(await json<Brand>(res)).toMatchObject({ hasUploadedLogo: false, useWordmark: true, logoUrl: null });
    expect((await logo(makeRequest("/api/brand/logo"))).status).toBe(404);
  });
});

describe("restablecer y favicon", () => {
  it("reset vuelve a brand.config.ts, quita el logo e invalida la caché", async () => {
    await put(body());
    await upload(file(makePng(), "logo.png", "image/png"));
    const res = await settingsReset.POST();
    expect(res.status).toBe(200);
    expect(await json<Brand>(res)).toMatchObject({
      name: brandConfig.name,
      colors: brandConfig.colors,
      micasOptions: brandConfig.micasOptions,
      hasUploadedLogo: false,
      printMode: "color",
    });
    expect(revalidateTag).toHaveBeenLastCalledWith("settings", { expire: 0 });
  });

  it("el favicon usa la inicial y el color primario guardados", async () => {
    await put(body());
    const res = await icon();
    const svg = await res.text();
    expect(res.headers.get("content-type")).toBe("image/svg+xml");
    expect(svg).toContain(`fill="${SAMPLE_THEMES.tabaco.colors.primary}"`);
    expect(svg).toMatch(/>V<\/text>/);
  });

  it("el favicon no permite inyectar marcado con el nombre", async () => {
    await put(body({ brand: { ...body().brand, name: '"/><script>x' } }));
    expect(await (await icon()).text()).not.toContain("<script");
  });
});
