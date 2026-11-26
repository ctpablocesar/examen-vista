/**
 * Devuelve una ruta interna segura para redirigir (evita open redirects como
 * "//evil.com" o "/\evil.com", que el navegador resuelve a otro dominio).
 */
export function safeInternalPath(value: string | null | undefined, fallback: string, blocked: string[] = []) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001F]/.test(value)) return fallback;
  try {
    const base = "http://internal.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) return fallback;
    const path = `${url.pathname}${url.search}${url.hash}`;
    if (blocked.some((b) => url.pathname === b || url.pathname.startsWith(`${b}/`))) return fallback;
    return path;
  } catch {
    return fallback;
  }
}
