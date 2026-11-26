import "server-only";
import { createHash } from "node:crypto";
import zlib from "node:zlib";
import DOMPurify from "isomorphic-dompurify";
import { resolveBrand } from "@/lib/brand";
import { connectDB } from "@/lib/db";
import { Settings, SETTINGS_KEY, type SettingsDoc } from "@/models/Settings";
export { defaultSettingsDoc } from "@/lib/settings-defaults";
import { LOGO_MAX_BYTES } from "@/schemas/settings";

export async function readResolvedBrand() {
  await connectDB();
  const doc = await Settings.findOne({ key: SETTINGS_KEY }).select("-brand.logo.data").lean<SettingsDoc>();
  return resolveBrand(doc);
}

type LogoResult = { ok: true; data: string; mimeType: string; hash: string } | { ok: false; error: string };

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** PNG estructuralmente válido: firma, IHDR con dimensiones, CRC correctos, IDAT e IEND final. */
function isPng(buf: Buffer) {
  if (buf.length < 8 + 25 + 12 + 12 || !PNG.every((b, i) => buf[i] === b)) return false;
  let offset = 8;
  let first = true;
  let hasData = false;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (end > buf.length) return false;
    const crc = buf.readUInt32BE(offset + 8 + length);
    if (zlib.crc32(buf.subarray(offset + 4, offset + 8 + length)) !== crc) return false;
    if (first) {
      if (type !== "IHDR" || length !== 13) return false;
      if (buf.readUInt32BE(offset + 8) === 0 || buf.readUInt32BE(offset + 12) === 0) return false;
      first = false;
    }
    if (type === "IDAT") hasData = true;
    if (type === "IEND") return hasData && end === buf.length;
    offset = end;
  }
  return false;
}

/** WebP estructuralmente válido: cabecera RIFF con tamaño correcto y primer bloque VP8/VP8L/VP8X completo. */
function isWebp(buf: Buffer) {
  if (buf.length < 30) return false;
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return false;
  const riffSize = buf.readUInt32LE(4);
  if (riffSize + 8 !== buf.length && riffSize + 9 !== buf.length) return false;
  const chunk = buf.toString("ascii", 12, 16);
  const chunkSize = buf.readUInt32LE(16);
  if (!["VP8 ", "VP8L", "VP8X"].includes(chunk) || chunkSize === 0 || 20 + chunkSize > buf.length) return false;
  return true;
}

/** Referencias que no sean anclas internas (#id) ni imágenes embebidas. */
const SAFE_REF = String.raw`(?:#|data:image\/(?:png|webp|jpe?g);base64,)`;
const SVG_DANGER = new RegExp(
  [
    String.raw`<script`,
    String.raw`<foreignObject`,
    String.raw`<iframe`,
    String.raw`<embed`,
    String.raw`<object`,
    String.raw`<style`,
    String.raw`<!ENTITY`,
    String.raw`\bon[a-z]+\s*=`,
    String.raw`javascript:`,
    // href / xlink:href con o sin comillas que no apunten a #id o data:image
    String.raw`\bhref\s*=\s*(?!["']?\s*${SAFE_REF})`,
    String.raw`url\(\s*(?!["']?\s*${SAFE_REF})`,
    String.raw`@import`,
  ].join("|"),
  "i",
);

/** Valida tipo real (por firma, no por extensión) y tamaño; sanea SVG y rechaza los que traen scripts. */
export function validateLogo(buf: Buffer, declaredType: string): LogoResult {
  if (buf.length === 0) return { ok: false, error: "El archivo está vacío" };
  if (buf.length > LOGO_MAX_BYTES) return { ok: false, error: "El logo debe pesar 1 MB o menos" };

  let mimeType: string;
  let bytes = buf;

  if (isPng(buf)) mimeType = "image/png";
  else if (isWebp(buf)) mimeType = "image/webp";
  else {
    const text = buf.toString("utf8").replace(/^\uFEFF/, "").trim();
    const looksSvg = /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(text);
    if (!looksSvg || (declaredType && declaredType !== "image/svg+xml")) {
      return { ok: false, error: "Formato no permitido. Usa PNG, WebP o SVG." };
    }
    if (SVG_DANGER.test(text)) {
      return { ok: false, error: "El SVG contiene scripts o enlaces externos. Exporta el logo como PNG o un SVG simple." };
    }
    const clean = DOMPurify.sanitize(text, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ["script", "foreignObject", "style"],
      ALLOWED_URI_REGEXP: new RegExp(`^${SAFE_REF}`, "i"),
    });
    if (!/^<svg[\s>]/i.test(clean.trim()) || SVG_DANGER.test(clean)) return { ok: false, error: "No se pudo leer el SVG" };
    mimeType = "image/svg+xml";
    bytes = Buffer.from(clean, "utf8");
  }

  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
  return { ok: true, data: bytes.toString("base64"), mimeType, hash };
}
