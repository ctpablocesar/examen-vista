import { z } from "zod";

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;

export function cleanText(value: string) {
  return value.replace(CONTROL_CHARS, "").replace(/[<>]/g, "").trim();
}

/** Texto libre saneado: sin caracteres de control ni < >, recortado y con longitud máxima. */
export const text = (max: number, message = `Máximo ${max} caracteres`) =>
  z.string().max(max, message).transform(cleanText);

export const requiredText = (max: number, requiredMessage: string) =>
  z
    .string()
    .max(max, `Máximo ${max} caracteres`)
    .transform(cleanText)
    .refine((v) => v.length > 0, requiredMessage);

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Identificador inválido");
