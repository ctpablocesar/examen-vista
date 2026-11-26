import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { defaultSettingsDoc } from "@/lib/settings-defaults";
import { LoginAttempt } from "@/models/LoginAttempt";
import { Receta } from "@/models/Receta";
import { Settings } from "@/models/Settings";
import { User } from "@/models/User";
import { assertLocalMongo } from "../../setup/guard";
import { EXTRA_RECETAS, RECETA, RECETA_ID, RECETA_LARGA, RECETA_LARGA_ID, USERS } from "./data";

const toDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

/** Deja la base E2E en el estado inicial conocido. */
export async function seedE2E(uri: string) {
  assertLocalMongo(uri);
  await mongoose.connect(uri);
  try {
    await Promise.all(
      (await mongoose.connection.db!.collections()).map((c) => c.deleteMany({})),
    );
    await Promise.all([User.syncIndexes(), Receta.syncIndexes(), Settings.syncIndexes(), LoginAttempt.syncIndexes()]);

    await Settings.create(defaultSettingsDoc());
    const created = await User.insertMany(
      await Promise.all(
        Object.values(USERS).map(async (u) => ({
          name: u.name,
          username: u.username,
          role: u.role,
          active: "active" in u ? u.active : true,
          passwordHash: await bcrypt.hash(u.password, 10),
        })),
      ),
    );
    const adminId = created.find((u) => u.username === USERS.admin.username)!._id;
    const fixedTime = new Date("2026-01-15T16:00:00.000Z");

    await Receta.collection.insertMany([
      { ...RECETA, _id: new mongoose.Types.ObjectId(RECETA_ID), fecha: toDate(RECETA.fecha), createdBy: adminId, createdAt: fixedTime, updatedAt: fixedTime },
      {
        ...RECETA_LARGA,
        _id: new mongoose.Types.ObjectId(RECETA_LARGA_ID),
        fecha: toDate("2025-06-01"),
        createdBy: adminId,
        createdAt: fixedTime,
        updatedAt: fixedTime,
      },
      ...Array.from({ length: EXTRA_RECETAS }, (_, i) => ({
        ...RECETA,
        nombre: `Paciente Lista ${String(i + 1).padStart(2, "0")}`,
        tel: `618 100 ${String(i).padStart(4, "0")}`,
        fecha: toDate(`2025-${String((i % 9) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`),
        createdBy: adminId,
        createdAt: new Date(fixedTime.getTime() - (i + 1) * 60_000),
        updatedAt: new Date(fixedTime.getTime() - (i + 1) * 60_000),
      })),
    ]);
  } finally {
    await mongoose.disconnect();
  }
}
