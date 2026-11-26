"use client";

import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errorMessage, FormAlert, Spinner } from "@/components/ui/form";
import { api, ApiError } from "@/lib/api-client";
import { ROLE_LABELS } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { createUserSchema, type CreateUserInput, type UserDTO } from "@/schemas/usuario";
import { PasswordField } from "./PasswordField";

export function UserForm({ onDone, onCancel }: { onDone: (user: UserDTO) => void; onCancel: () => void }) {
  const queryClient = useQueryClient();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});

  const create = useMutation({
    mutationFn: (values: CreateUserInput) => api<UserDTO>("/api/usuarios", { method: "POST", json: values }),
    onSuccess: (user) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.usuarios() });
      onDone(user);
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fieldErrors) setServerErrors(error.fieldErrors);
    },
  });

  const form = useForm({
    defaultValues: { name: "", username: "", password: "", role: "operador" } as CreateUserInput,
    validators: { onChange: createUserSchema },
    onSubmit: async ({ value }) => {
      await create.mutateAsync(value).catch(() => {});
    },
  });

  const general = create.error && !(create.error instanceof ApiError && create.error.fieldErrors) ? create.error.message : null;

  return (
    <form
      noValidate
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <form.Field name="name">
        {(field) => {
          const error = (field.state.meta.isTouched || form.state.submissionAttempts > 0 ? errorMessage(field.state.meta.errors) : undefined) ?? serverErrors.name;
          return (
            <div>
              <label htmlFor="u-name" className="field-label">
                Nombre completo
              </label>
              <input
                id="u-name"
                className="line-input"
                data-autofocus
                autoComplete="off"
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                aria-invalid={Boolean(error)}
              />
              {error ? <p className="field-error">{error}</p> : null}
            </div>
          );
        }}
      </form.Field>

      <form.Field name="username">
        {(field) => {
          const error = (field.state.meta.isTouched || form.state.submissionAttempts > 0 ? errorMessage(field.state.meta.errors) : undefined) ?? serverErrors.username;
          return (
            <div>
              <label htmlFor="u-username" className="field-label">
                Usuario o correo
              </label>
              <input
                id="u-username"
                className="line-input"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={field.state.value}
                onChange={(e) => {
                  field.handleChange(e.target.value);
                  setServerErrors((s) => ({ ...s, username: "" }));
                }}
                onBlur={field.handleBlur}
                aria-invalid={Boolean(error)}
              />
              {error ? <p className="field-error">{error}</p> : null}
            </div>
          );
        }}
      </form.Field>

      <form.Field name="password">
        {(field) => (
          <PasswordField
            id="u-password"
            label="Contraseña inicial"
            value={field.state.value}
            onChange={(v) => {
              field.handleChange(v);
              setServerErrors((s) => ({ ...s, password: "" }));
            }}
            onBlur={field.handleBlur}
            error={(field.state.meta.isTouched || form.state.submissionAttempts > 0 ? errorMessage(field.state.meta.errors) : undefined) || serverErrors.password}
          />
        )}
      </form.Field>

      <form.Field name="role">
        {(field) => (
          <fieldset>
            <legend className="field-label">Rol</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {(["operador", "admin"] as const).map((role) => (
                <label
                  key={role}
                  className={`flex cursor-pointer gap-3 border p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-accent ${
                    field.state.value === role ? "border-brand-primary bg-brand-tint" : "border-brand-border hover:border-brand-primary/60"
                  }`}
                >
                  <input
                    type="radio"
                    name="role"
                    value={role}
                    checked={field.state.value === role}
                    onChange={() => field.handleChange(role)}
                    className="mt-1 accent-[var(--brand-primary)]"
                  />
                  <span>
                    <span className="block font-semibold">{ROLE_LABELS[role]}</span>
                    <span className="block text-xs text-brand-muted">
                      {role === "operador" ? "Captura, consulta e imprime recetas." : "Todo, incluidos usuarios y configuración."}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </form.Field>

      <FormAlert message={general} />

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancelar
        </button>
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(submitting) => (
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Spinner /> : null}
              Crear usuario
            </button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
