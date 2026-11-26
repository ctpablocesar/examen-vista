/**
 * pnpm seed
 * Crea (o actualiza) el administrador inicial y el documento Settings con brand.config.ts.
 * No sobrescribe una configuración existente salvo con --reset-settings.
 */
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

async function main() {
  const { default: mongoose } = await import("mongoose");
  const { default: bcrypt } = await import("bcryptjs");
  const { User } = await import("@/models/User");
  const { Settings, SETTINGS_KEY } = await import("@/models/Settings");
  const { Receta } = await import("@/models/Receta");
  const { LoginAttempt } = await import("@/models/LoginAttempt");
  const { defaultSettingsDoc } = await import("@/lib/settings-defaults");
  const { password: passwordSchema, usernameField } = await import("@/schemas/usuario");

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Falta MONGODB_URI en .env.local");

  const username = usernameField.parse(process.env.SEED_ADMIN_USERNAME ?? "admin");
  const rawPassword = process.env.SEED_ADMIN_PASSWORD;
  const name = process.env.SEED_ADMIN_NAME ?? "Administrador";
  if (!rawPassword) throw new Error("Falta SEED_ADMIN_PASSWORD en .env.local");
  const pwd = passwordSchema.safeParse(rawPassword);
  if (!pwd.success) throw new Error(`SEED_ADMIN_PASSWORD inválida: ${pwd.error.issues[0]?.message}`);

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  console.log("Conectado a MongoDB");

  await Promise.all([User.syncIndexes(), Settings.syncIndexes(), Receta.syncIndexes(), LoginAttempt.syncIndexes()]);
  console.log("Índices sincronizados");

  const passwordHash = await bcrypt.hash(rawPassword, 12);
  const existing = await User.findOne({ username });
  if (existing) {
    existing.set({ passwordHash, role: "admin", active: true, tokenVersion: (existing.tokenVersion ?? 0) + 1 });
    await existing.save();
    console.log(`Administrador "${username}" actualizado`);
  } else {
    await User.create({ name, username, passwordHash, role: "admin", active: true });
    console.log(`Administrador "${username}" creado`);
  }

  const resetSettings = process.argv.includes("--reset-settings");
  const current = await Settings.findOne({ key: SETTINGS_KEY });
  if (!current || resetSettings) {
    await Settings.replaceOne({ key: SETTINGS_KEY }, defaultSettingsDoc(), { upsert: true });
    console.log("Configuración de marca creada con brand.config.ts");
  } else {
    console.log("La configuración de marca ya existe (usa --reset-settings para restablecerla)");
  }

  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  const { default: mongoose } = await import("mongoose");
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
