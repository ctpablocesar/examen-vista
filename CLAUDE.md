# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

Sistema white-label para ópticas: versión digital del formato impreso "EXAMEN DE LA VISTA" (captura, historial, impresión A6 apaisada, usuarios y marca configurable). Código, UI, mensajes y comentarios están en **español**; mantén ese idioma. El `README.md` documenta a fondo la instalación, la seguridad, la impresión y el alta de ópticas nuevas.

**Stack:** Next.js 16 (App Router, `cacheComponents: true`, Turbopack) · React 19 · TypeScript · MongoDB/Mongoose 9 · Tailwind CSS 4 · TanStack Query/Table/Form · Zod 4 · JWT con `jose` en cookie httpOnly · bcryptjs. Gestor de paquetes: **pnpm**.

> Next 16 difiere de lo que conoces: el middleware es `proxy.ts`, el caché usa `'use cache'` + `cacheTag`/`cacheLife`. Consulta `node_modules/next/dist/docs/` antes de escribir código de Next.

## Comandos

```bash
pnpm dev                     # desarrollo (requiere .env.local con MONGODB_URI y SESSION_SECRET)
pnpm build / pnpm start
pnpm lint                    # eslint
pnpm typecheck               # next typegen && tsc --noEmit
pnpm seed [--reset-settings] # admin inicial + Settings desde brand.config.ts

pnpm test                    # Vitest (unit, api, componentes) ~15 s
pnpm test tests/api/recetas.test.ts          # un archivo
pnpm test -t "nombre de la prueba"           # por nombre
pnpm test --project node | --project jsdom   # un solo proyecto de Vitest

pnpm test:e2e                # Playwright: hace next build en .next-e2e (~3 min)
E2E_SKIP_BUILD=1 pnpm test:e2e print.spec.ts -g "monocromo"  # iterar sin reconstruir
pnpm test:e2e print.spec.ts --update-snapshots               # regenerar capturas de la hoja
pnpm test:all
```

Primera vez para E2E: `pnpm exec playwright install chromium`.

## Arquitectura

### Rutas (`app/`)
- Grupos: `(auth)/login`, `(app)/…` (recetas, usuarios, configuracion; con `AppHeader`), `(print)/recetas/[id]/imprimir` (sin UI de la app, llama a `window.print()`).
- `app/api/**/route.ts`: toda la mutación y lectura de datos del cliente pasa por route handlers JSON (no hay Server Actions). El cliente los consume con TanStack Query vía `lib/api-client.ts` y claves de `lib/query-keys.ts`.

### Autorización en tres capas
1. `proxy.ts`: verifica el JWT y el rol por prefijo de ruta (`PAGE_PERMISSIONS` en `lib/permissions.ts`).
2. Cada route handler empieza con `const auth = await authorize("permiso"); if (!auth.ok) return auth.response;` y cada página de servidor protegida usa `requirePageUser(permiso)` (`lib/auth/session.ts`). Ambas verifican **contra la base**: usuario activo y `tokenVersion` igual al `tv` del JWT. Incrementa `tokenVersion` al desactivar, cambiar rol o restablecer contraseña para revocar sesiones.
3. La UI oculta lo que el rol no puede usar (`can(role, permiso)`).

Los permisos (`receta:create`, `usuarios:manage`, `settings:manage`…) se definen sólo en `lib/permissions.ts`. Invariantes: nadie se desactiva a sí mismo y siempre queda al menos un admin activo.

### Patrón de route handler
Validar con el schema Zod compartido de `schemas/` (`safeParse`), y ante error devolver `jsonError(400, …, { fieldErrors: fieldErrors(error) })` (`lib/http.ts`); las claves con puntos (`"rx.od.esf"`) se mapean a campos del formulario. Llamar `connectDB()` (`lib/db.ts`, conexión cacheada en `globalThis`) antes de usar modelos. Respuestas con datos de pacientes llevan `Cache-Control: private, no-store`. Búsquedas de texto usan `escapeRegex`/`accentInsensitive`. Los módulos de servidor importan `"server-only"`.

### Marca (white-label)
- Fuente única: `getBrand()` en `lib/brand.ts` combina documento `Settings` (Mongo) > `NEXT_PUBLIC_BRAND_*` > `brand.config.ts`. Está cacheada con `'use cache'` + `cacheTag("settings")`; al guardar en `/api/settings*` se invalida con `revalidateTag`. Sin `MONGODB_URI` (p. ej. en build) cae a `brand.config.ts`.
- `components/ThemeProvider.tsx` inyecta variables CSS `--brand-*` en `<html>`; Tailwind las expone como `bg-brand-primary`, `text-brand-text`, etc. **No escribas colores hex en componentes.** Los colores se validan como hex (`lib/theme.ts`, que también calcula contraste WCAG).
- El catálogo de micas viene de la marca y se valida en el servidor al crear/editar recetas.

### Hoja de receta
`components/receta/RecetaSheet.tsx` + `receta-sheet.css` es **un solo componente** para capturar (con `RecetaForm`/TanStack Form), ver e imprimir; el modo se comparte vía `sheet-context.tsx`. Mide exactamente 148 × 105 mm con tipografía en `pt`, frente y reverso como dos páginas. Cualquier cambio visual afecta las capturas de referencia en `tests/e2e/__screenshots__/` (dependen del SO/Chromium).

### Datos
Modelos Mongoose en `models/` (`User`, `Receta`, `Settings` —documento único con `SETTINGS_KEY`—, `LoginAttempt` para el rate limit del login en `lib/auth/rate-limit.ts`). Cada despliegue = una óptica = una base de datos.

## Pruebas
- Vitest tiene dos proyectos (`vitest.config.mts`): `node` (`tests/unit`, `tests/api`; MongoDB en memoria compartido vía `tests/setup/mongo-global.ts`, archivos en serie) y `jsdom` (`tests/components`). `server-only` se sustituye por un módulo vacío; `TZ=America/Mexico_City`.
- Las pruebas **nunca** usan `MONGODB_URI` ni `.env.local`: `tests/setup/guard.ts` aborta si la URI no es local.
- Las pruebas de API llaman directamente a las funciones exportadas de los route handlers; helpers en `tests/helpers/` (`request.ts`, `fixtures.ts`, `images.ts`).
- E2E (`tests/e2e/run.ts`): Mongo en memoria con datos fijos (`tests/e2e/support/data.ts`), build en `.next-e2e` (`NEXT_DIST_DIR`), `next start` en el puerto 3201, un worker y reloj fijado al 15/01/2026.
