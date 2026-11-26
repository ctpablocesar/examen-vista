"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { BrandMark } from "@/components/BrandMark";
import { useBrand } from "@/components/Providers";
import { errorMessage, FormAlert, Spinner } from "@/components/ui/form";
import { api, ApiError } from "@/lib/api-client";
import { safeInternalPath } from "@/lib/safe-path";
import { loginSchema, type LoginInput } from "@/schemas/auth";


export function LoginForm() {
  const brand = useBrand();
  const router = useRouter();
  const params = useSearchParams();

  const login = useMutation({
    mutationFn: (values: LoginInput) => api<{ user: unknown }>("/api/auth/login", { method: "POST", json: values }),
    onSuccess: () => {
      router.replace(safeInternalPath(params.get("next"), "/recetas", ["/login", "/api"]));
      router.refresh();
    },
  });

  const form = useForm({
    defaultValues: { username: "", password: "" } as LoginInput,
    validators: { onSubmit: loginSchema },
    onSubmit: async ({ value }) => {
      await login.mutateAsync(value).catch(() => {});
    },
  });

  const serverError = login.error instanceof ApiError ? login.error.message : login.error ? "No se pudo iniciar sesión" : null;
  const p = brand.professional;

  return (
    <div className="w-full max-w-[34rem] animate-rise">
      <div className="border-[3px] border-double border-brand-primary bg-brand-surface p-1.5 shadow-[0_1px_0_var(--brand-border)]">
        <div className="border border-brand-primary/40 px-6 pt-6 pb-7 sm:px-9 sm:pt-7 sm:pb-9">
          <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-brand-primary pb-4">
            <BrandMark brand={brand} size={2.6} unit="rem" imgClassName="max-h-16 max-w-56" />
            <div className="text-right text-[0.78rem] leading-snug text-brand-primary">
              <p className="font-bold uppercase tracking-wide">
                {p.title} {p.name}
              </p>
              <p className="uppercase">{p.address}</p>
              <p className="uppercase">{p.city}</p>
            </div>
          </header>

          <h1 className="mt-5 text-[1.05rem] font-bold uppercase tracking-[0.08em] text-brand-primary" style={{ fontStretch: "85%" }}>
            Iniciar sesión
          </h1>
          <p className="mt-1 text-sm text-brand-muted">Entra con el usuario que te dio el administrador.</p>
          {params.get("expirada") === "1" && !login.error ? (
            <div className="mt-4">
              <FormAlert tone="success" message="Tu sesión terminó (cambió tu usuario o tu contraseña). Inicia sesión de nuevo." />
            </div>
          ) : null}

          <form
            className="mt-6 space-y-5"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void form.handleSubmit();
            }}
          >
            <form.Field name="username">
              {(field) => {
                const error = errorMessage(field.state.meta.errors);
                return (
                  <div>
                    <div className="flex items-end gap-3">
                      <label htmlFor="username" className="shrink-0 pb-1.5 text-[0.8rem] font-bold uppercase tracking-wide text-brand-primary" style={{ fontStretch: "85%" }}>
                        Usuario
                      </label>
                      <input
                        id="username"
                        name="username"
                        autoComplete="username"
                        autoCapitalize="none"
                        spellCheck={false}
                        className="line-input"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? "username-error" : undefined}
                      />
                    </div>
                    {error ? (
                      <p id="username-error" className="field-error">
                        {error}
                      </p>
                    ) : null}
                  </div>
                );
              }}
            </form.Field>

            <form.Field name="password">
              {(field) => {
                const error = errorMessage(field.state.meta.errors);
                return (
                  <div>
                    <div className="flex items-end gap-3">
                      <label htmlFor="password" className="shrink-0 pb-1.5 text-[0.8rem] font-bold uppercase tracking-wide text-brand-primary" style={{ fontStretch: "85%" }}>
                        Contraseña
                      </label>
                      <input
                        id="password"
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        className="line-input"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? "password-error" : undefined}
                      />
                    </div>
                    {error ? (
                      <p id="password-error" className="field-error">
                        {error}
                      </p>
                    ) : null}
                  </div>
                );
              }}
            </form.Field>

            <FormAlert message={serverError} />

            <form.Subscribe selector={(s) => s.isSubmitting}>
              {(submitting) => (
                <button type="submit" className="btn btn-primary mt-2 w-full" disabled={submitting || login.isSuccess}>
                  {submitting || login.isSuccess ? <Spinner /> : null}
                  {login.isSuccess ? "Entrando…" : "Entrar"}
                </button>
              )}
            </form.Subscribe>
          </form>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-brand-muted">
        ¿Problemas para entrar? Llama al {p.phone}
      </p>
    </div>
  );
}
