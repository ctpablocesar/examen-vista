import { describe, expect, it } from "vitest";
import { LoginAttempt } from "@/models/LoginAttempt";
import { Receta } from "@/models/Receta";
import { Settings } from "@/models/Settings";
import { User } from "@/models/User";
import { createUser } from "../helpers/fixtures";

describe("modelos e índices", () => {
  it("Receta indexa nombre (texto), tel y fecha", async () => {
    await Receta.syncIndexes();
    const keys = (await Receta.collection.indexes()).map((i) => i.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ _fts: "text" }),
        { nombre: 1 },
        { tel: 1 },
        { fecha: -1, createdAt: -1 },
      ]),
    );
  });

  it("username es único y se guarda en minúsculas", async () => {
    await User.syncIndexes();
    await createUser({ username: "ANA" });
    expect((await User.findOne().lean())!.username).toBe("ana");
    await expect(createUser({ username: "ana" })).rejects.toThrow(/duplicate key/);
  });

  it("el hash de contraseña no se devuelve por defecto y tokenVersion inicia en 0", async () => {
    await createUser({ username: "ana" });
    const u = await User.findOne().lean();
    expect(u).not.toHaveProperty("passwordHash");
    expect(u!.tokenVersion).toBe(0);
  });

  it("LoginAttempt expira solo (índice TTL) y Settings es único por key", async () => {
    await Promise.all([LoginAttempt.syncIndexes(), Settings.syncIndexes()]);
    const ttl = (await LoginAttempt.collection.indexes()).find((i) => i.key.expiresAt === 1);
    expect(ttl?.expireAfterSeconds).toBe(0);
    await Settings.create({ key: "singleton", brand: {} });
    await expect(Settings.create({ key: "singleton", brand: {} })).rejects.toThrow(/duplicate key/);
  });

  it("Receta exige nombre, fecha y createdBy, y limita longitudes", async () => {
    await expect(Receta.create({ nombre: "x" })).rejects.toThrow(/fecha|createdBy/);
    const admin = await createUser({ role: "admin" });
    await expect(Receta.create({ nombre: "x".repeat(121), fecha: new Date(), createdBy: admin._id })).rejects.toThrow(/nombre/);
  });
});
