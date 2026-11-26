import { AsyncLocalStorage } from "node:async_hooks";
import { NextRequest } from "next/server";

/** Almacén de cookies que devuelve el mock de next/headers. */
class CookieStore {
  private jar = new Map<string, string>();
  get(name: string) {
    const value = this.jar.get(name);
    return value === undefined ? undefined : { name, value };
  }
  getAll() {
    return [...this.jar].map(([name, value]) => ({ name, value }));
  }
  has(name: string) {
    return this.jar.has(name);
  }
  set(name: string, value: string) {
    this.jar.set(name, value);
  }
  delete(name: string) {
    this.jar.delete(name);
  }
  clear() {
    this.jar.clear();
  }
  header() {
    return this.getAll()
      .map((c) => `${c.name}=${c.value}`)
      .join("; ");
  }
}

export const cookieStore = new CookieStore();

const scoped = new AsyncLocalStorage<CookieStore>();

/** Almacén activo: el de la petición en curso (withCookie) o el global. */
export function currentCookies() {
  return scoped.getStore() ?? cookieStore;
}

/** Ejecuta fn como si llegara con esa cookie de sesión (permite peticiones paralelas con identidades distintas). */
export function withSession<T>(token: string, fn: () => Promise<T>) {
  const store = new CookieStore();
  store.set("optica_session", token);
  return scoped.run(store, fn);
}

type Options = {
  method?: string;
  body?: unknown;
  rawBody?: BodyInit;
  headers?: Record<string, string>;
  ip?: string;
};

export function makeRequest(path: string, { method = "GET", body, rawBody, headers = {}, ip = "10.0.0.1" }: Options = {}) {
  const h = new Headers(headers);
  if (body !== undefined) h.set("content-type", "application/json");
  h.set("x-forwarded-for", ip);
  const cookie = cookieStore.header();
  if (cookie) h.set("cookie", cookie);
  return new NextRequest(new URL(path, "http://localhost:3000"), {
    method,
    headers: h,
    body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
}

export function ctx<T extends Record<string, string>>(params: T) {
  return { params: Promise.resolve(params) };
}

export async function json<T = Record<string, unknown>>(response: Response) {
  return (await response.json()) as T;
}
