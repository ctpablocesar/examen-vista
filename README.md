# Examen de la vista: sistema white-label para ópticas

Versión digital del formato impreso **"EXAMEN DE LA VISTA"**: captura con el mismo diseño del papel, impresión en **A6 apaisado** idéntica a la hoja física, historial con búsqueda y gestión de usuarios. El nombre, el logo, los colores y los datos del optometrista se configuran sin tocar el código, así que el mismo producto sirve para cualquier óptica.

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · MongoDB/Mongoose · Tailwind CSS 4 · TanStack Query, Table y Form · Zod · sesiones JWT (`jose`) en cookie httpOnly · bcrypt.

---

## Instalación

Requisitos: Node 20.9 o superior, pnpm 9 o superior y una base de MongoDB (Atlas o propia).

```bash
pnpm install
cp .env.example .env.local     # completa MONGODB_URI, SESSION_SECRET y el admin inicial
pnpm seed                      # crea el admin y la configuración de marca
pnpm dev                       # http://localhost:3000
```

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Servidor de desarrollo |
| `pnpm build` / `pnpm start` | Build y servidor de producción |
| `pnpm seed` | Crea o actualiza el administrador inicial y crea `Settings` con `brand.config.ts` si no existe |
| `pnpm seed --reset-settings` | Además, restablece la marca a los valores de `brand.config.ts` |
| `pnpm lint` / `pnpm typecheck` | Revisión de código y tipos |
| `pnpm test` / `pnpm test:e2e` / `pnpm test:all` | Pruebas (ver [Pruebas](#pruebas)) |

## Variables de entorno

| Variable | Obligatoria | Descripción |
| --- | --- | --- |
| `MONGODB_URI` | sí | Conexión a la base de **esta** óptica (incluye el nombre de la base, ej. `.../opticas-central?retryWrites=true`) |
| `SESSION_SECRET` | sí | Mínimo 32 caracteres. Genera uno con `openssl rand -base64 48` |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | para `pnpm seed` | Admin inicial (contraseña de 8 caracteres o más, con letras y números) |
| `NEXT_PUBLIC_BRAND_*` | no | Marca por defecto del despliegue (nombre, optometrista, dirección, colores…). Ver `.env.example` |

Las variables sensibles viven solo en `.env.local` (ignorado por git) o en el panel del hosting.

---

## Marca configurable (white-label)

Toda la identidad sale de **una sola fuente de verdad**, en este orden de prioridad:

1. **`/configuracion`** (solo admin): documento `Settings` en MongoDB. Ahí se editan el nombre, el lema, el logo (PNG, WebP o SVG de hasta 1 MB) o el logotipo textual con fuente manuscrita, los colores (con vista previa en vivo y validación WCAG AA), los datos del optometrista, el catálogo de micas, el pie de la hoja y la tinta de impresión (a color o monocromo). El botón "Restablecer valores por defecto" vuelve a los valores de los puntos 2 y 3.
2. **Variables `NEXT_PUBLIC_BRAND_*`** del despliegue.
3. **`brand.config.ts`**: valores por defecto con tipos (incluye los temas de ejemplo *Azul marino*, *Verde bosque* y *Tabaco (oscuro)*).

Cómo funciona:

- `getBrand()` (`lib/brand.ts`) combina las tres fuentes, valida los colores como hex y se cachea con `'use cache'` y la etiqueta `settings`. Al guardar en `/configuracion` se invalida con `revalidateTag`, así que el cambio se ve en la siguiente carga sin redeploy.
- `ThemeProvider` (componente de servidor) inyecta las variables `--brand-*` en `<html>`, de modo que no hay parpadeo de colores. Tailwind las expone como `bg-brand-primary`, `text-brand-text`, etc. **Ningún componente tiene colores hex escritos a mano.**
- El login, el encabezado, el formulario, el detalle, la hoja impresa, el `<title>` y el favicon (`/api/brand/icon` o el logo subido) leen de la marca.
- En la impresión a color, si el color principal no contrasta lo suficiente con el papel blanco, se oscurece automáticamente. En modo monocromo todo sale en tinta negra.

### Dar de alta una óptica nueva

Cada óptica tiene **su propio despliegue y su propia base de datos**:

1. **Base de datos:** en MongoDB Atlas crea un cluster o reutiliza uno, y crea un usuario de base de datos. En *Network Access* permite las IP de tu hosting (en Vercel, `0.0.0.0/0` o la integración oficial de Atlas). Copia la URI y agrégale el nombre de la base, por ejemplo `/optica-vista-clara`.
2. **Proyecto:** en Vercel, importa el repositorio como proyecto nuevo (ej. `optica-vista-clara`).
3. **Variables:** define `MONGODB_URI`, `SESSION_SECRET` (uno nuevo por óptica) y, si quieres, los `NEXT_PUBLIC_BRAND_*` con el nombre y los datos de la óptica.
4. **Datos iniciales:** en tu máquina, con esas mismas variables en `.env.local`, ejecuta `pnpm seed` para crear el admin y la marca inicial.
5. **Despliegue y marca:** despliega, entra como admin y termina la marca en **Configuración** (logo, colores, micas). No hace falta tocar código.
6. **Usuarios:** crea a los operadores en **Usuarios**.

---

## Roles y permisos

| Acción | admin | operador |
| --- | :-: | :-: |
| Crear recetas, ver el historial y el detalle, imprimir | ✓ | ✓ |
| Editar y eliminar recetas | ✓ | |
| Usuarios (crear, desactivar o reactivar, restablecer contraseña) | ✓ | |
| Configuración de la marca | ✓ | |

Los permisos se aplican en tres capas:

1. `proxy.ts` (antes `middleware`) verifica la sesión y el rol por ruta.
2. Cada route handler y cada página de admin verifica la sesión **contra la base de datos** y el permiso (`lib/permissions.ts`). Cada usuario tiene una versión de sesión (`tokenVersion`) que sube al desactivarlo, cambiarle el rol o restablecer su contraseña: sus sesiones abiertas dejan de valer en la siguiente petición y debe volver a entrar.
3. La interfaz oculta lo que el rol no puede usar.

Además, no se permite desactivarse a uno mismo ni dejar el sistema sin un administrador activo.

## Seguridad

- Contraseñas con bcrypt (costo 12). La respuesta del login tarda lo mismo exista o no el usuario.
- Límite de intentos de login guardado en MongoDB (sirve con varias instancias serverless), por ventana de 15 minutos: 5 fallos por usuario e IP, 30 por IP y 20 por usuario desde cualquier IP. Las llaves se guardan como hash. La IP sale de `x-forwarded-for`: en Vercel la fija el proxy; si alojas la app tú mismo, ponla detrás de un proxy (Nginx, Caddy) que la sobrescriba. Aun sin proxy, el límite por usuario frena los ataques que cambian de IP.
- Contraseñas de 8 a 72 bytes (bcrypt ignora lo que pase de 72) con letras y números.
- Redirecciones (`?next=`, `?from=`) sólo a rutas internas del sitio.
- Cookie de sesión `httpOnly`, `secure` (en producción) y `sameSite=lax`, con vigencia de 8 horas.
- Validación con Zod (el mismo schema en el cliente y el servidor). Los textos se sanean (sin caracteres de control ni `< >`) y los filtros de búsqueda escapan expresiones regulares.
- Logo: tipo real verificado por firma, máximo 1 MB. Los SVG con scripts, manejadores `on*`, `foreignObject` o enlaces externos se rechazan, y los demás se sanean con DOMPurify. Se sirve con `nosniff` y CSP restrictiva.
- Los colores se validan como hex antes de inyectarlos en CSS.
- La ruta de impresión exige la misma sesión y los mismos permisos que el detalle. Las respuestas con datos de pacientes llevan `Cache-Control: private, no-store`.
- No se registran datos de pacientes en los logs.

---

## Impresión en A6

La hoja (`components/receta/RecetaSheet.tsx` y `receta-sheet.css`) es un único componente para capturar, ver e imprimir. Mide exactamente **148 × 105 mm**, con tipografía en `pt`. El frente y el reverso son **dos páginas** (`break-after: page`) y se fuerza `print-color-adjust: exact` para conservar los colores y los marcos.

Flujo: al guardar una receta aparece el diálogo **Imprimir examen** / **Ver receta** / **Nueva receta**. "Imprimir examen" abre `/recetas/[id]/imprimir`, que espera los datos, las fuentes y el logo, llama a `window.print()` y al cerrar el diálogo regresa al historial. Ahí también puedes elegir **Imprimir: Ambos / Frente / Reverso** y hay un botón "Imprimir" por si el navegador bloquea la impresión automática.

En el diálogo de impresión:

- **Papel:** A6 (148 × 105 mm), orientación **horizontal**.
- **Escala:** 100 % (o "Tamaño real"). No uses "Ajustar a la página".
- **Márgenes:** Ninguno.
- **Encabezados y pies de página:** desactivados.
- **Gráficos de fondo:** activados (en Chrome: *Más opciones* → *Gráficos de fondo*).
- **Doble cara:** activa "Imprimir en ambos lados". Si el reverso sale de cabeza, cambia entre "voltear por borde largo" y "voltear por borde corto".

### Definir A6 si tu impresora no lo ofrece

- **Chrome (cualquier sistema):** Chrome toma el tamaño de la hoja (`@page size: 148mm 105mm`). Si en *Tamaño del papel* no aparece A6, configúralo en el sistema operativo (ver abajo) y vuelve a abrir el diálogo.
- **Windows:** *Configuración* → *Bluetooth y dispositivos* → *Impresoras y escáneres* → tu impresora → *Preferencias de impresión* → *Papel/Calidad* → *Personalizado…* → crea "A6" de **148 × 105 mm** (o 105 × 148 mm con orientación horizontal). En algunos controladores está en *Propiedades del servidor de impresión* → *Formularios* → *Crear un nuevo formulario*.
- **macOS:** en el diálogo de impresión, *Tamaño del papel* → *Gestionar tamaños personalizados…* → **+** → ancho **148 mm**, alto **105 mm**, márgenes en 0 (o "Área no imprimible: definido por el usuario") → guarda como "A6 apaisado".
- **Linux (CUPS):** en *Configurar página* elige "A6" o crea un tamaño personalizado de 148 × 105 mm.

Para verificar sin gastar papel: en el diálogo elige *Guardar como PDF* y confirma que el PDF tiene 2 páginas de 148 × 105 mm.

---

## Despliegue

- **Vercel (recomendado):** importa el repositorio y define las variables. Las rutas de API corren en Node (bcrypt y Mongoose). La conexión a MongoDB se reutiliza entre invocaciones. La caché de marca usa etiquetas y se invalida al guardar.
- **Servidor propio o Docker:** `pnpm build && pnpm start` con las mismas variables, detrás de HTTPS (la cookie es `secure` en producción).

## Pruebas

| Comando | Qué ejecuta | Tiempo aprox. |
| --- | --- | --- |
| `pnpm test` | Vitest: schemas, utilidades, route handlers, proxy, modelos (MongoDB en memoria) y componentes (jsdom) | 15 s |
| `pnpm test:e2e` | Playwright + Chromium: flujos reales en el navegador, PDF A6, marca, accesibilidad (axe) y responsive | 3 min (incluye `next build`) |
| `pnpm test:all` | Las dos anteriores | 3–4 min |

Antes de la primera vez: `pnpm install` y `pnpm exec playwright install chromium`. MongoDB en memoria descarga su binario en el primer uso y lo guarda en caché.

**Las pruebas nunca tocan tu base real.** No leen `MONGODB_URI` ni `.env.local`: arrancan un MongoDB en memoria, y un guard aborta si la conexión no es local (`tests/setup/guard.ts`). Para el E2E, `tests/e2e/run.ts`:

1. Arranca MongoDB en memoria y siembra datos fijos (`tests/e2e/support/data.ts`): un admin, un operador, un usuario inactivo y 29 recetas.
2. Construye la app en `.next-e2e` con esa base y un entorno controlado (sin `.env.local`), para que la marca prerenderizada sea la de prueba.
3. Levanta `next start` en el puerto 3201 y ejecuta Playwright con un solo worker y el reloj fijado al 15/01/2026.

Puedes pasar argumentos a Playwright: `pnpm test:e2e print.spec.ts -g "monocromo"`. Para iterar sin reconstruir: `E2E_SKIP_BUILD=1 pnpm test:e2e`. El reporte HTML queda en `playwright-report/` y los rastros de fallos en `test-results/`.

| Archivo | Cubre |
| --- | --- |
| `tests/unit/schemas.test.ts` | Graduación (±, decimales, coma), eje 0–180, fechas reales, contraseñas, colores hex, micas |
| `tests/unit/lib.test.ts` | Permisos, contraste WCAG y temas, rutas seguras, JWT, marca, validación de logos |
| `tests/api/*.test.ts` | Login y límites de intentos, revocación de sesiones, matriz rol × endpoint, CRUD y búsqueda, usuarios, configuración y logo, proxy, índices |
| `tests/components/*.test.tsx` | `RecetaSheet` (lectura y edición), errores por campo, diálogo post-guardado, formulario de usuarios |
| `tests/e2e/*.spec.ts` | auth, permisos, formulario, historial, impresión (PDF 148 × 105 mm, Frente/Reverso/Ambos, color y monocromo, capturas), marca, usuarios, a11y, responsive (390/768/1280 px) |

**Capturas de referencia.** Las de la hoja impresa están en `tests/e2e/__screenshots__/`. Dependen del sistema operativo y de la versión de Chromium: si cambias el diseño de la hoja a propósito o corres en otro sistema (por ejemplo, Linux en CI), regénéralas con `pnpm test:e2e print.spec.ts --update-snapshots` y revisa las imágenes antes de guardarlas.

## Estructura

```
app/
  (auth)/login                    Inicio de sesión con la marca
  (app)/recetas                   Historial (TanStack Table, paginación en servidor)
  (app)/recetas/nueva             Captura (TanStack Form + RecetaSheet)
  (app)/recetas/[id]              Detalle, y edición solo para admin
  (print)/recetas/[id]/imprimir   Impresión A6 sin interfaz de la app
  (app)/usuarios, (app)/configuracion
  api/…                           Route handlers con permisos en cada uno
components/   receta/ (RecetaSheet, RecetaForm, PrintView…), recetas/, usuarios/, configuracion/, ui/
lib/          auth/, brand.ts, theme.ts, recetas.ts, query-keys.ts, permissions.ts…
models/       User, Receta, Settings, LoginAttempt
schemas/      Zod compartido cliente/servidor
brand.config.ts
scripts/seed.ts
```
