import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, inject, vi } from "vitest";
import { cookieStore, currentCookies } from "../helpers/request";
import { assertLocalMongo } from "./guard";

process.env.MONGODB_URI = assertLocalMongo(inject("mongoUri"));
process.env.SESSION_SECRET = "test-secret-de-pruebas-con-mas-de-32-caracteres";
for (const key of Object.keys(process.env)) if (key.startsWith("NEXT_PUBLIC_BRAND_")) delete process.env[key];

// next/headers sólo existe dentro de una petición de Next: se sustituye por un almacén de cookies controlable.
vi.mock("next/headers", () => ({
  cookies: async () => currentCookies(),
  headers: async () => new Headers(),
}));

// La caché de Next ('use cache') no existe en Vitest: se registran las invalidaciones para verificarlas.
vi.mock("next/cache", () => ({
  cacheTag: vi.fn(),
  cacheLife: vi.fn(),
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
  updateTag: vi.fn(),
}));

beforeAll(async () => {
  const { connectDB } = await import("@/lib/db");
  await connectDB();
  if (!mongoose.connection.host.match(/^(127\.0\.0\.1|localhost)$/)) throw new Error("Conexión no local");
});

beforeEach(async () => {
  cookieStore.clear();
  vi.clearAllMocks();
  const db = mongoose.connection.db;
  if (db) {
    const collections = await db.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  (globalThis as { __mongoose?: unknown }).__mongoose = undefined;
});
