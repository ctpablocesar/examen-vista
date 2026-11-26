import { z } from "zod";
import { requiredText, text } from "./common";

const GRAD_RE = /^(?:[+-]?\d{1,2}(?:[.,]\d{1,2})?|PL|PLANO|N|NEUTRO)$/i;

/** Graduación flexible: "", "-1.25", "+0.50", "2", "PL". La coma decimal se normaliza a punto. */
export const graduacion = z
  .string()
  .max(8, "Máximo 8 caracteres")
  .transform((v) => v.trim().replace(",", ".").toUpperCase())
  .refine((v) => v === "" || GRAD_RE.test(v), "Usa un valor como -1.25 o +0.50");

export const eje = z
  .string()
  .max(4, "Eje entre 0 y 180")
  .transform((v) => v.trim().replace("°", ""))
  .refine((v) => v === "" || (/^\d{1,3}$/.test(v) && Number(v) <= 180), "Eje entre 0 y 180");

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** true sólo para fechas de calendario reales (rechaza 2026-02-30, 2026-13-01…). */
export function isCalendarDate(value: string) {
  if (!ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return y >= 1900 && y <= 2200 && date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export const fecha = z
  .string()
  .regex(ISO_DATE, "Elige una fecha válida")
  .refine(isCalendarDate, "Elige una fecha válida");

const av = text(20);
const ojos = (max: number) => z.object({ od: text(max), oi: text(max) });
const grad = z.object({ esf: graduacion, cyl: graduacion, eje, add: graduacion });
const querato = z.object({ valor: text(30), ac: text(30) });

export const recetaSchema = z.object({
  fecha,
  nombre: requiredText(120, "Escribe el nombre del paciente"),
  tel: z
    .string()
    .max(20, "Máximo 20 caracteres")
    .transform((v) => v.trim())
    .refine((v) => /^[0-9+()\-.\s]*$/.test(v), "Sólo números, espacios y + - ( )"),
  avSC: z.object({ od: av, oi: av }),
  rxAnterior: ojos(60),
  rx: z.object({ od: grad, oi: grad }),
  di: text(20),
  alturaBif: text(20),
  micas: text(60),
  avCC: z.object({ od: av, oi: av }),
  queratometrias: z.object({ od: querato, oi: querato }),
  observaciones: text(600),
  hipertenso: text(60),
  diabetico: text(60),
  otros: text(240),
  edad: z
    .string()
    .max(3, "Edad entre 0 y 120")
    .transform((v) => v.trim())
    .refine((v) => v === "" || (/^\d{1,3}$/.test(v) && Number(v) <= 120), "Edad entre 0 y 120"),
  ocupacion: text(80),
  reviso: text(80),
});

export type RecetaInput = z.input<typeof recetaSchema>;
export type RecetaValues = z.output<typeof recetaSchema>;

/** Receta tal como la devuelve la API (JSON). */
export type RecetaDTO = RecetaValues & {
  id: string;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type RecetaListItem = {
  id: string;
  fecha: string;
  nombre: string;
  tel: string;
  edad: string;
  micas: string;
  createdBy: string;
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
};

export function todayISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatFecha(iso: string) {
  if (!ISO_DATE.test(iso)) return iso;
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

const eyes = () => ({ od: "", oi: "" });
const emptyGrad = () => ({ esf: "", cyl: "", eje: "", add: "" });

export function emptyReceta(overrides: Partial<RecetaInput> = {}): RecetaInput {
  return {
    fecha: todayISO(),
    nombre: "",
    tel: "",
    avSC: eyes(),
    rxAnterior: eyes(),
    rx: { od: emptyGrad(), oi: emptyGrad() },
    di: "",
    alturaBif: "",
    micas: "",
    avCC: eyes(),
    queratometrias: { od: { valor: "", ac: "" }, oi: { valor: "", ac: "" } },
    observaciones: "",
    hipertenso: "",
    diabetico: "",
    otros: "",
    edad: "",
    ocupacion: "",
    reviso: "",
    ...overrides,
  };
}

export const recetaListQuerySchema = z.object({
  search: z.string().trim().max(80).optional().default(""),
  from: z.union([fecha, z.literal("")]).optional().default(""),
  to: z.union([fecha, z.literal("")]).optional().default(""),
  page: z.coerce.number().int().min(1).max(10_000).optional().default(1),
  pageSize: z.coerce.number().int().min(5).max(100).optional().default(20),
});

export type RecetaListQuery = z.input<typeof recetaListQuerySchema>;
