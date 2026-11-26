"use client";

/** Normaliza los errores de TanStack Form (strings o issues de Standard Schema). */
export function errorMessage(errors: readonly unknown[] | undefined): string | undefined {
  if (!errors?.length) return undefined;
  for (const e of errors) {
    if (!e) continue;
    if (typeof e === "string") return e;
    if (Array.isArray(e)) {
      const nested = errorMessage(e);
      if (nested) return nested;
    }
    if (typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") {
      return (e as { message: string }).message;
    }
  }
  return undefined;
}

export function FormAlert({ message, tone = "danger" }: { message?: string | null; tone?: "danger" | "success" }) {
  if (!message) return null;
  return (
    <p
      role={tone === "danger" ? "alert" : "status"}
      className={`border-l-[3px] py-1.5 pl-3 text-sm ${
        tone === "danger" ? "border-brand-danger text-brand-danger" : "border-brand-success text-brand-success"
      }`}
    >
      {message}
    </p>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
    />
  );
}
