import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const empty = fileURLToPath(new URL("./tests/setup/empty.ts", import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    // "server-only" lanza al importarse fuera de un Server Component de Next.
    alias: { "server-only": empty },
  },
  test: {
    // Hora local fija: las fechas "de hoy" y las mostradas no dependen de la máquina.
    env: { TZ: "America/Mexico_City" },
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["tests/unit/**/*.test.ts", "tests/api/**/*.test.ts"],
          globalSetup: ["tests/setup/mongo-global.ts"],
          setupFiles: ["tests/setup/node.ts"],
          // Una sola base en memoria compartida: los archivos corren uno tras otro.
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
      {
        extends: true,
        test: {
          name: "jsdom",
          environment: "jsdom",
          include: ["tests/components/**/*.test.tsx"],
          setupFiles: ["tests/setup/dom.ts"],
        },
      },
    ],
  },
});
