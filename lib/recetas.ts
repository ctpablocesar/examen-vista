import "server-only";
import { isValidObjectId, type QueryFilter } from "mongoose";
import { connectDB } from "@/lib/db";
import { accentInsensitive, escapeRegex } from "@/lib/http";
import { Receta, type RecetaDoc } from "@/models/Receta";
import "@/models/User";
import type { Paginated, RecetaDTO, RecetaListItem, RecetaValues } from "@/schemas/receta";
import { recetaListQuerySchema, type RecetaListQuery } from "@/schemas/receta";

const toISODate = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");
const toDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

type Lean = RecetaDoc & { createdAt: Date; updatedAt: Date; createdBy: unknown };

const s = (v: unknown) => (typeof v === "string" ? v : "");
const eyes = (v?: { od?: unknown; oi?: unknown } | null) => ({ od: s(v?.od), oi: s(v?.oi) });
const grad = (v?: { esf?: unknown; cyl?: unknown; eje?: unknown; add?: unknown } | null) => ({
  esf: s(v?.esf),
  cyl: s(v?.cyl),
  eje: s(v?.eje),
  add: s(v?.add),
});
const kera = (v?: { valor?: unknown; ac?: unknown } | null) => ({ valor: s(v?.valor), ac: s(v?.ac) });

function creator(value: unknown): RecetaDTO["createdBy"] {
  if (value && typeof value === "object" && "name" in value) {
    const v = value as { _id: unknown; name: string };
    return { id: String(v._id), name: v.name };
  }
  return null;
}

export function serializeReceta(doc: Lean): RecetaDTO {
  return {
    id: String(doc._id),
    fecha: toISODate(doc.fecha),
    nombre: doc.nombre,
    tel: s(doc.tel),
    avSC: eyes(doc.avSC),
    rxAnterior: eyes(doc.rxAnterior),
    rx: { od: grad(doc.rx?.od), oi: grad(doc.rx?.oi) },
    di: s(doc.di),
    alturaBif: s(doc.alturaBif),
    micas: s(doc.micas),
    avCC: eyes(doc.avCC),
    queratometrias: { od: kera(doc.queratometrias?.od), oi: kera(doc.queratometrias?.oi) },
    observaciones: s(doc.observaciones),
    hipertenso: s(doc.hipertenso),
    diabetico: s(doc.diabetico),
    otros: s(doc.otros),
    edad: s(doc.edad),
    ocupacion: s(doc.ocupacion),
    reviso: s(doc.reviso),
    createdBy: creator(doc.createdBy),
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

export async function getReceta(id: string): Promise<RecetaDTO | null> {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const doc = await Receta.findById(id).populate("createdBy", "name").lean<Lean>();
  return doc ? serializeReceta(doc) : null;
}

export async function listRecetas(input: RecetaListQuery): Promise<Paginated<RecetaListItem>> {
  const q = recetaListQuerySchema.parse(input);
  const filter: QueryFilter<RecetaDoc> = {};

  if (q.search) {
    const digits = q.search.replace(/\D/g, "");
    const or: QueryFilter<RecetaDoc>[] = [{ nombre: { $regex: accentInsensitive(q.search), $options: "i" } }];
    if (digits.length >= 3) {
      // Teléfono: ignora espacios y guiones guardados ("618 811-62-25" coincide con "6188116225").
      or.push({ tel: { $regex: digits.split("").map(escapeRegex).join("[\\s\\-().+]*") } });
    }
    filter.$or = or;
  }
  if (q.from || q.to) {
    filter.fecha = {};
    if (q.from) filter.fecha.$gte = toDate(q.from);
    if (q.to) filter.fecha.$lte = toDate(q.to);
  }

  await connectDB();
  const [total, docs] = await Promise.all([
    Receta.countDocuments(filter),
    Receta.find(filter)
      .sort({ fecha: -1, createdAt: -1 })
      .skip((q.page - 1) * q.pageSize)
      .limit(q.pageSize)
      .select("fecha nombre tel edad micas createdBy")
      .populate("createdBy", "name")
      .lean<Lean[]>(),
  ]);

  return {
    items: docs.map((d) => ({
      id: String(d._id),
      fecha: toISODate(d.fecha),
      nombre: d.nombre,
      tel: s(d.tel),
      edad: s(d.edad),
      micas: s(d.micas),
      createdBy: creator(d.createdBy)?.name ?? "",
    })),
    total,
    page: q.page,
    pageSize: q.pageSize,
    pageCount: Math.max(1, Math.ceil(total / q.pageSize)),
  };
}

export function toRecetaDoc(values: RecetaValues) {
  return { ...values, fecha: toDate(values.fecha) };
}
