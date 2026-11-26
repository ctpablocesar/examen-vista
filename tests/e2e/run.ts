/**
 * pnpm test:e2e [-- argumentos de playwright]
 *
 * 1. Arranca MongoDB en memoria (nunca toca la base real).
 * 2. Siembra datos fijos.
 * 3. Construye la app en .next-e2e con ESA base y un entorno controlado
 *    (sin leer .env.local: el build prerenderiza la marca y no debe usar Atlas).
 * 4. Levanta `next start` en :3201 y ejecuta Playwright.
 *
 * E2E_SKIP_BUILD=1 reutiliza el build anterior (sólo para iterar en local).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { rmSync } from "node:fs";
import { MongoMemoryServer } from "mongodb-memory-server";
import { assertLocalMongo } from "../setup/guard";
import { BASE_URL, PORT, SESSION_SECRET } from "./support/data";
import { seedE2E } from "./support/seed";

const DIST = ".next-e2e";
const BRAND_ENV_KEYS = [
  "NEXT_PUBLIC_BRAND_NAME",
  "NEXT_PUBLIC_BRAND_TAGLINE",
  "NEXT_PUBLIC_BRAND_LOGO_URL",
  "NEXT_PUBLIC_BRAND_WORDMARK_FONT",
  "NEXT_PUBLIC_BRAND_PRIMARY",
  "NEXT_PUBLIC_BRAND_ACCENT",
  "NEXT_PUBLIC_BRAND_PROFESSIONAL",
  "NEXT_PUBLIC_BRAND_PROFESSIONAL_TITLE",
  "NEXT_PUBLIC_BRAND_CEDULA",
  "NEXT_PUBLIC_BRAND_ADDRESS",
  "NEXT_PUBLIC_BRAND_PHONE",
  "NEXT_PUBLIC_BRAND_CITY",
  "NEXT_PUBLIC_BRAND_PRINT_FOOTER",
  "NEXT_PUBLIC_BRAND_PRINT_MODE",
];
const NEXT_BIN = "node_modules/.bin/next";
const PLAYWRIGHT_BIN = "node_modules/.bin/playwright";

function run(cmd: string, args: string[], env: NodeJS.ProcessEnv, label: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(cmd, args, { env, stdio: "inherit" });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${label} terminó con código ${code}`))));
  });
}

async function waitForServer(url: string, server: ChildProcess, timeoutMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (server.exitCode !== null) throw new Error("next start terminó antes de estar listo");
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // aún no escucha
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`El servidor no respondió en ${timeoutMs} ms`);
}

async function main() {
  const mongo = await MongoMemoryServer.create();
  const uri = assertLocalMongo(mongo.getUri("optica-e2e"));
  let server: ChildProcess | undefined;

  const env: NodeJS.ProcessEnv = { NODE_ENV: "production" };
  // Se copia el entorno sin variables de la app ni de marca: todo lo relevante se fija aquí.
  for (const [k, v] of Object.entries(process.env)) {
    if (k === "MONGODB_URI" || k === "SESSION_SECRET" || k.startsWith("NEXT_PUBLIC_BRAND_") || k.startsWith("SEED_ADMIN_")) continue;
    env[k] = v;
  }
  Object.assign(env, {
    MONGODB_URI: uri,
    SESSION_SECRET,
    TZ: "America/Mexico_City",
    NEXT_DIST_DIR: DIST,
    NEXT_TELEMETRY_DISABLED: "1",
    // Next no carga .env* si el entorno ya fue procesado: así .env.local (Atlas) nunca entra.
    __NEXT_PROCESSED_ENV: "true",
  });
  // Por si Next aun así lee .env.local: una variable ya definida (aunque vacía) nunca se sobrescribe.
  for (const key of BRAND_ENV_KEYS) env[key] = "";

  const cleanup = async () => {
    if (server && server.exitCode === null) server.kill("SIGTERM");
    await mongo.stop();
  };
  process.on("SIGINT", () => void cleanup().then(() => process.exit(130)));

  try {
    console.log(`\n[e2e] MongoDB en memoria: ${uri}`);
    await seedE2E(uri);
    console.log("[e2e] Datos sembrados");

    if (process.env.E2E_SKIP_BUILD !== "1") {
      rmSync(DIST, { recursive: true, force: true });
      await run(NEXT_BIN, ["build"], { ...env, NODE_ENV: "production" }, "next build");
    }

    server = spawn(NEXT_BIN, ["start", "-p", String(PORT)], { env: { ...env, NODE_ENV: "production" }, stdio: ["ignore", "inherit", "inherit"] });
    await waitForServer(`${BASE_URL}/login`, server);
    console.log(`[e2e] Servidor listo en ${BASE_URL}`);

    await run(PLAYWRIGHT_BIN, ["test", ...process.argv.slice(2)], { ...process.env, E2E_MONGO_URI: uri, TZ: "America/Mexico_City" }, "playwright");
  } finally {
    await cleanup();
  }
}

main().catch((error) => {
  console.error(`[e2e] ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
