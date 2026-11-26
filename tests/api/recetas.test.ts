import type { Types } from "mongoose";
import { beforeEach, describe, expect, it } from "vitest";
import * as recetas from "@/app/api/recetas/route";
import * as receta from "@/app/api/recetas/[id]/route";
import { Receta } from "@/models/Receta";
import { Settings } from "@/models/Settings";
import type { Paginated, RecetaDTO, RecetaListItem } from "@/schemas/receta";
import { createUser, insertReceta, loginAs, recetaPayload, seedSettings } from "../helpers/fixtures";
import { ctx, json, makeRequest } from "../helpers/request";

let adminId: Types.ObjectId;

beforeEach(async () => {
  // Catálogo propio (distinto al de brand.config) para demostrar que se lee el de la base.
  await seedSettings({ micasOptions: ["ORGANICO AR", "POLICARBONATO", "BIF FT BLANCO"] });
  const admin = await createUser({ username: "admin", role: "admin", name: "Dra. Admin" });
  adminId = admin._id;
  await loginAs(admin);
});

const create = (body: unknown) => recetas.POST(makeRequest("/api/recetas", { method: "POST", body }));
const list = async (q: Record<string, string> = {}) => {
  const res = await recetas.GET(makeRequest(`/api/recetas?${new URLSearchParams(q)}`));
  return { res, body: await json<Paginated<RecetaListItem>>(res) };
};
const get = async (id: string) => receta.GET(makeRequest(`/api/recetas/${id}`), ctx({ id }));

describe("crear y leer", () => {
  it("guarda todos los campos del formato y los devuelve idénticos", async () => {
    const payload = recetaPayload({
      avSC: { od: "20/40", oi: "20/60" },
      rxAnterior: { od: "-1.00 x 180", oi: "-1.25" },
      di: "64",
      alturaBif: "18",
      micas: "policarbonato",
      avCC: { od: "20/20", oi: "20/25" },
      queratometrias: { od: { valor: "43.25", ac: "44.00" }, oi: { valor: "43.50", ac: "44.25" } },
      observaciones: "Revisión anual",
      hipertenso: "Sí",
      diabetico: "No",
      otros: "Cirugía 2019",
      ocupacion: "Profesor",
    });
    const res = await create(payload);
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const { id } = await json<{ id: string }>(res);

    const read = await get(id);
    expect(read.status).toBe(200);
    const dto = await json<RecetaDTO>(read);
    const { id: _id, createdBy, createdAt, updatedAt, ...values } = dto;
    expect(values).toEqual(payload);
    expect(createdBy).toEqual({ id: String(adminId), name: "Dra. Admin" });
    expect(createdAt).toBe(updatedAt);
    expect(_id).toBe(id);
  });

  it("normaliza graduaciones (coma decimal) al guardar", async () => {
    const res = await create(recetaPayload({ rx: { od: { esf: "-1,5", cyl: "", eje: "90°", add: "" }, oi: { esf: "pl", cyl: "", eje: "", add: "" } } }));
    const dto = await json<RecetaDTO>(await get((await json<{ id: string }>(res)).id));
    expect(dto.rx.od).toEqual({ esf: "-1.5", cyl: "", eje: "90", add: "" });
    expect(dto.rx.oi.esf).toBe("PL");
  });

  it("errores por campo con rutas anidadas", async () => {
    const res = await create(recetaPayload({ nombre: "", rx: { od: { esf: "abc", cyl: "", eje: "181", add: "" }, oi: { esf: "", cyl: "", eje: "", add: "" } } }));
    expect(res.status).toBe(400);
    expect((await json<{ fieldErrors: Record<string, string> }>(res)).fieldErrors).toEqual({
      nombre: "Escribe el nombre del paciente",
      "rx.od.esf": "Usa un valor como -1.25 o +0.50",
      "rx.od.eje": "Eje entre 0 y 180",
    });
    expect(await Receta.countDocuments()).toBe(0);
  });

  it("rechaza una fecha imposible (2026-02-30) en vez de moverla al 2 de marzo", async () => {
    const res = await create(recetaPayload({ fecha: "2026-02-30" }));
    expect(res.status).toBe(400);
    expect((await json<{ fieldErrors: Record<string, string> }>(res)).fieldErrors.fecha).toBe("Elige una fecha válida");
  });

  it("la fecha se guarda tal cual, sin corrimiento por zona horaria", async () => {
    const { id } = await json<{ id: string }>(await create(recetaPayload({ fecha: "2026-03-01" })));
    expect((await json<RecetaDTO>(await get(id))).fecha).toBe("2026-03-01");
  });

  it("micas: valida contra el catálogo ACTIVO en la base (no el de brand.config)", async () => {
    const fuera = await create(recetaPayload({ micas: "MONOF BLANCO" }));
    expect(fuera.status).toBe(400);
    expect((await json<{ fieldErrors: Record<string, string> }>(fuera)).fieldErrors).toEqual({ micas: "Elige una opción del catálogo" });
    expect((await create(recetaPayload({ micas: "ORGANICO AR" }))).status).toBe(201);
    expect((await create(recetaPayload({ micas: "" }))).status).toBe(201);
  });

  it("no acepta que el cliente fije createdBy ni otros campos internos", async () => {
    const otro = await createUser({ username: "otro" });
    const res = await create({ ...recetaPayload(), createdBy: String(otro._id), _id: "6650f0f0f0f0f0f0f0f0f0f0" });
    const { id } = await json<{ id: string }>(res);
    expect(id).not.toBe("6650f0f0f0f0f0f0f0f0f0f0");
    expect((await json<RecetaDTO>(await get(id))).createdBy?.id).toBe(String(adminId));
  });

  it("guarda texto con < > saneado (sin HTML)", async () => {
    const { id } = await json<{ id: string }>(await create(recetaPayload({ nombre: "<img src=x onerror=alert(1)>Ana" })));
    expect((await json<RecetaDTO>(await get(id))).nombre).toBe("img src=x onerror=alert(1)Ana");
  });

  it("404 para id inexistente o mal formado", async () => {
    for (const id of ["6650f0f0f0f0f0f0f0f0f0f0", "no-es-id", "{$ne:1}"]) {
      const res = await get(id);
      expect(res.status).toBe(404);
      expect((await res.json()).error).toBe("No encontramos esta receta");
    }
  });
});

describe("editar y eliminar (admin)", () => {
  it("PUT actualiza, registra quién editó y cambia updatedAt", async () => {
    const r = await insertReceta(adminId);
    const id = String(r._id);
    const res = await receta.PUT(makeRequest(`/api/recetas/${id}`, { method: "PUT", body: recetaPayload({ nombre: "Juan Editado", edad: "59" }) }), ctx({ id }));
    expect(res.status).toBe(200);
    const dto = await json<RecetaDTO>(res);
    expect(dto).toMatchObject({ nombre: "Juan Editado", edad: "59" });
    const doc = await Receta.findById(id).lean();
    expect(String(doc!.updatedBy)).toBe(String(adminId));
    expect(doc!.updatedAt.getTime()).toBeGreaterThanOrEqual(doc!.createdAt.getTime());
  });

  it("PUT conserva una mica que ya no está en el catálogo, pero no permite cambiar a otra inventada", async () => {
    const r = await Receta.create({ ...recetaPayload({ micas: "MICA ANTIGUA" }), fecha: new Date("2026-01-15T00:00:00Z"), createdBy: adminId });
    const id = String(r._id);
    const keep = await receta.PUT(makeRequest(`/api/recetas/${id}`, { method: "PUT", body: recetaPayload({ micas: "MICA ANTIGUA", edad: "60" }) }), ctx({ id }));
    expect(keep.status).toBe(200);
    const change = await receta.PUT(makeRequest(`/api/recetas/${id}`, { method: "PUT", body: recetaPayload({ micas: "OTRA INVENTADA" }) }), ctx({ id }));
    expect(change.status).toBe(400);
  });

  it("PUT inválido no modifica la receta", async () => {
    const r = await insertReceta(adminId);
    const id = String(r._id);
    const res = await receta.PUT(makeRequest(`/api/recetas/${id}`, { method: "PUT", body: recetaPayload({ nombre: "", edad: "999" }) }), ctx({ id }));
    expect(res.status).toBe(400);
    expect((await Receta.findById(id).lean())!.nombre).toBe("Juan Pérez Rodríguez");
  });

  it("DELETE borra y un segundo DELETE da 404", async () => {
    const r = await insertReceta(adminId);
    const id = String(r._id);
    expect((await receta.DELETE(makeRequest(`/api/recetas/${id}`, { method: "DELETE" }), ctx({ id }))).status).toBe(200);
    expect(await Receta.countDocuments()).toBe(0);
    expect((await receta.DELETE(makeRequest(`/api/recetas/${id}`, { method: "DELETE" }), ctx({ id }))).status).toBe(404);
    expect((await receta.PUT(makeRequest(`/api/recetas/${id}`, { method: "PUT", body: recetaPayload() }), ctx({ id }))).status).toBe(404);
  });
});

describe("búsqueda, filtros y paginación", () => {
  beforeEach(async () => {
    await insertReceta(adminId, { nombre: "María García López", tel: "618 811-62-25", fecha: "2026-01-10" });
    await insertReceta(adminId, { nombre: "José Martínez", tel: "(618) 120 3344", fecha: "2026-02-01" });
    await insertReceta(adminId, { nombre: "Ana Garcia Ruiz", tel: "6181112233", fecha: "2026-03-05" });
    await insertReceta(adminId, { nombre: "Pedro Núñez", tel: "", fecha: "2025-12-31" });
  });

  const names = (b: Paginated<RecetaListItem>) => b.items.map((i) => i.nombre);

  it("sin filtros devuelve todo, más reciente primero, sin datos de más", async () => {
    const { res, body } = await list();
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(names(body)).toEqual(["Ana Garcia Ruiz", "José Martínez", "María García López", "Pedro Núñez"]);
    expect(body).toMatchObject({ total: 4, page: 1, pageSize: 20, pageCount: 1 });
    expect(Object.keys(body.items[0]).sort()).toEqual(["createdBy", "edad", "fecha", "id", "micas", "nombre", "tel"]);
    expect(body.items[0].createdBy).toBe("Dra. Admin");
  });

  it("por nombre, sin importar acentos ni mayúsculas", async () => {
    expect(names((await list({ search: "garcia" })).body)).toEqual(["Ana Garcia Ruiz", "María García López"]);
    expect(names((await list({ search: "MARTÍNEZ" })).body)).toEqual(["José Martínez"]);
    expect(names((await list({ search: "nunez" })).body)).toEqual(["Pedro Núñez"]);
  });

  it("por teléfono con o sin espacios, guiones o paréntesis", async () => {
    expect(names((await list({ search: "6188116225" })).body)).toEqual(["María García López"]);
    expect(names((await list({ search: "811-62" })).body)).toEqual(["María García López"]);
    expect(names((await list({ search: "618 120 33" })).body)).toEqual(["José Martínez"]);
    expect(names((await list({ search: "618" })).body)).toHaveLength(3);
  });

  it("caracteres especiales de regex se buscan literalmente", async () => {
    expect((await list({ search: ".*" })).body.total).toBe(0);
    expect((await list({ search: "(" })).body.total).toBe(0);
  });

  it("por rango de fechas inclusivo", async () => {
    expect(names((await list({ from: "2026-01-10", to: "2026-02-01" })).body)).toEqual(["José Martínez", "María García López"]);
    expect(names((await list({ from: "2026-03-01" })).body)).toEqual(["Ana Garcia Ruiz"]);
    expect(names((await list({ to: "2025-12-31" })).body)).toEqual(["Pedro Núñez"]);
    expect(names((await list({ search: "garcia", from: "2026-02-01" })).body)).toEqual(["Ana Garcia Ruiz"]);
  });

  it("rechaza filtros inválidos con 400", async () => {
    for (const q of [{ page: "0" }, { page: "1.5" }, { pageSize: "500" }, { from: "2026-02-30" }] as Record<string, string>[]) {
      expect((await list(q)).res.status).toBe(400);
    }
  });
});

describe("paginación con muchos registros", () => {
  beforeEach(async () => {
    const base = new Date("2026-01-01T00:00:00Z").getTime();
    await Receta.insertMany(
      Array.from({ length: 27 }, (_, i) => ({
        ...recetaPayload({ nombre: `Paciente ${String(i + 1).padStart(2, "0")}` }),
        fecha: new Date(base + i * 86_400_000),
        createdBy: adminId,
      })),
    );
  });

  it("página 1 y 2 de 20, sin repetir ni perder registros", async () => {
    const p1 = (await list({ page: "1" })).body;
    const p2 = (await list({ page: "2" })).body;
    expect(p1).toMatchObject({ total: 27, pageCount: 2, page: 1 });
    expect(p1.items).toHaveLength(20);
    expect(p2.items).toHaveLength(7);
    expect(p1.items[0].nombre).toBe("Paciente 27");
    expect(p2.items.at(-1)!.nombre).toBe("Paciente 01");
    const ids = new Set([...p1.items, ...p2.items].map((i) => i.id));
    expect(ids.size).toBe(27);
  });

  it("tamaños 5 y 100, y página fuera de rango vacía", async () => {
    expect((await list({ pageSize: "5", page: "6" })).body).toMatchObject({ pageCount: 6, items: [expect.objectContaining({ nombre: "Paciente 02" }), expect.objectContaining({ nombre: "Paciente 01" })] });
    expect((await list({ pageSize: "100" })).body.items).toHaveLength(27);
    const out = (await list({ page: "9" })).body;
    expect(out.items).toEqual([]);
    expect(out.total).toBe(27);
  });

  it("misma fecha: desempata por creación más reciente", async () => {
    await Receta.deleteMany({});
    const fecha = new Date("2026-05-05T00:00:00Z");
    await Receta.create({ ...recetaPayload({ nombre: "Primero" }), fecha, createdBy: adminId, createdAt: new Date("2026-05-05T10:00:00Z") });
    await Receta.create({ ...recetaPayload({ nombre: "Segundo" }), fecha, createdBy: adminId, createdAt: new Date("2026-05-05T11:00:00Z") });
    expect((await list()).body.items.map((i) => i.nombre)).toEqual(["Segundo", "Primero"]);
  });
});

describe("catálogo de micas tras cambios en Settings", () => {
  it("una mica nueva del catálogo se acepta en cuanto se guarda en Settings", async () => {
    expect((await create(recetaPayload({ micas: "TRANSITIONS" }))).status).toBe(400);
    await Settings.updateOne({}, { $push: { micasOptions: "TRANSITIONS" } });
    expect((await create(recetaPayload({ micas: "transitions" }))).status).toBe(201);
  });
});
