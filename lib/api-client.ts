"use client";

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;
  constructor(status: number, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

/** fetch JSON con manejo uniforme de errores y redirección al login si la sesión expiró. */
export async function api<T>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, "Sin conexión. Revisa tu red e inténtalo de nuevo.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/auth/login")) {
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      // Recarga completa: descarta el caché de datos de la sesión anterior.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/api/auth/expired?next=${next}`);
    }
    throw new ApiError(
      response.status,
      data?.error ?? "Algo salió mal. Inténtalo de nuevo.",
      data?.fieldErrors,
    );
  }
  return data as T;
}
