"use client";

import { useState } from "react";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { PageHeader } from "@/components/layout/PageHeader";
import { Dialog } from "@/components/ui/Dialog";
import { errorMessage, FormAlert, Spinner } from "@/components/ui/form";
import { PlusIcon } from "@/components/ui/icons";
import { api } from "@/lib/api-client";
import { ROLE_LABELS } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { useMe } from "@/lib/use-me";
import { resetPasswordSchema, type UserDTO } from "@/schemas/usuario";
import { PasswordField } from "./PasswordField";
import { UserForm } from "./UserForm";

const features = tableFeatures({ columnMeta: {} as { className?: string } });
const helper = createColumnHelper<typeof features, UserDTO>();
const emptyUsers: UserDTO[] = [];

type Action = { type: "create" } | { type: "password"; user: UserDTO } | { type: "toggle"; user: UserDTO } | null;

export function UsuariosManager() {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const [action, setAction] = useState<Action>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const users = useQuery({
    queryKey: queryKeys.usuarios(),
    queryFn: () => api<{ items: UserDTO[] }>("/api/usuarios"),
  });

  const toggle = useMutation({
    mutationFn: (user: UserDTO) => api<UserDTO>(`/api/usuarios/${user.id}`, { method: "PATCH", json: { active: !user.active } }),
    onSuccess: (user) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.usuarios() });
      setAction(null);
      setNotice(user.active ? `${user.name} puede volver a entrar.` : `${user.name} ya no puede entrar al sistema.`);
    },
  });

  const columns = helper.columns([
    helper.accessor("name", {
      header: "Nombre",
      cell: (info) => (
        <span className="font-semibold">
          {info.getValue()}
          {info.row.original.id === me?.id ? <span className="ml-2 text-xs font-normal text-brand-muted">(tú)</span> : null}
        </span>
      ),
    }),
    helper.accessor("username", {
      header: "Usuario",
      cell: (info) => <span className="text-brand-muted">{info.getValue()}</span>,
      meta: { className: "hidden sm:table-cell" },
    }),
    helper.accessor("role", {
      header: "Rol",
      cell: (info) => ROLE_LABELS[info.getValue()],
      meta: { className: "hidden md:table-cell" },
    }),
    helper.accessor("active", {
      header: "Estado",
      cell: (info) =>
        info.getValue() ? (
          <span className="inline-flex items-center gap-1.5 text-sm text-brand-success">
            <span className="size-2 rounded-full bg-brand-success" aria-hidden /> Activo
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-sm text-brand-muted">
            <span className="size-2 rounded-full border border-brand-muted" aria-hidden /> Inactivo
          </span>
        ),
    }),
    helper.display({
      id: "acciones",
      header: () => <span className="sr-only">Acciones</span>,
      cell: (info) => {
        const u = info.row.original;
        const self = u.id === me?.id;
        return (
          <div className="flex justify-end gap-1">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAction({ type: "password", user: u })}>
              Restablecer contraseña
            </button>
            {!self ? (
              <button
                type="button"
                className={u.active ? "btn btn-danger btn-sm" : "btn btn-outline btn-sm"}
                onClick={() => (u.active ? setAction({ type: "toggle", user: u }) : toggle.mutate(u))}
                disabled={toggle.isPending && toggle.variables?.id === u.id}
              >
                {u.active ? "Desactivar" : "Reactivar"}
              </button>
            ) : null}
          </div>
        );
      },
      meta: { className: "w-px whitespace-nowrap" },
    }),
  ]);

  const table = useTable({ features, columns, data: users.data?.items ?? emptyUsers, getRowId: (u) => u.id });

  return (
    <>
      <PageHeader
        title="Usuarios"
        description="Quién puede entrar al sistema. Los operadores capturan, consultan e imprimen; los administradores además editan, eliminan y configuran."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAction({ type: "create" })}>
            <PlusIcon size={17} />
            Nuevo usuario
          </button>
        }
      />

      {notice ? (
        <div className="mb-4 flex items-center justify-between gap-3">
          <FormAlert tone="success" message={notice} />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNotice(null)}>
            Cerrar
          </button>
        </div>
      ) : null}
      {toggle.isError && action?.type !== "toggle" ? <FormAlert message={toggle.error.message} /> : null}

      {users.isError ? (
        <div role="alert" className="panel flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="font-semibold text-brand-danger">{users.error.message}</p>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void users.refetch()}>
            Reintentar
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[0.9375rem]">
            <thead>
              {table.getHeaderGroups().map((g) => (
                <tr key={g.id} className="border-b-[3px] border-double border-brand-primary">
                  {g.headers.map((h) => (
                    <th key={h.id} scope="col" className={`px-3 py-2.5 text-[0.8125rem] font-semibold text-brand-primary first:pl-1 ${h.column.columnDef.meta?.className ?? ""}`}>
                      {h.isPlaceholder ? null : <table.FlexRender header={h} />}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {users.isPending
                ? Array.from({ length: 3 }, (_, i) => (
                    <tr key={i} className="border-b border-brand-border">
                      <td className="py-3.5 pl-1" colSpan={5}>
                        <div className="skeleton h-5 w-full max-w-lg" />
                      </td>
                    </tr>
                  ))
                : table.getRowModel().rows.map((row) => (
                    <tr key={row.id} className={`border-b border-brand-border ${row.original.active ? "" : "text-brand-muted"}`}>
                      {row.getAllCells().map((cell) => (
                        <td key={cell.id} className={`px-3 py-2.5 align-middle first:pl-1 ${cell.column.columnDef.meta?.className ?? ""}`}>
                          <table.FlexRender cell={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={action?.type === "create"} onClose={() => setAction(null)} title="Nuevo usuario" description="Comparte el usuario y la contraseña con la persona; podrá entrar de inmediato.">
        {action?.type === "create" ? (
          <UserForm
            onCancel={() => setAction(null)}
            onDone={(u) => {
              setAction(null);
              setNotice(`Usuario “${u.username}” creado.`);
            }}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={action?.type === "password"}
        onClose={() => setAction(null)}
        title="Restablecer contraseña"
        description={action?.type === "password" ? `Nueva contraseña para ${action.user.name} (${action.user.username}).` : undefined}
      >
        {action?.type === "password" ? (
          <ResetPasswordForm
            user={action.user}
            onCancel={() => setAction(null)}
            onDone={() => {
              setNotice(`Contraseña de ${action.user.name} actualizada.`);
              setAction(null);
            }}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={action?.type === "toggle"}
        onClose={() => !toggle.isPending && setAction(null)}
        title={action?.type === "toggle" ? `¿Desactivar a ${action.user.name}?` : ""}
        description="No podrá entrar al sistema hasta que lo reactives. Sus recetas capturadas se conservan."
        footer={
          action?.type === "toggle" ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setAction(null)} data-autofocus disabled={toggle.isPending}>
                Cancelar
              </button>
              <button type="button" className="btn btn-danger-solid" onClick={() => toggle.mutate(action.user)} disabled={toggle.isPending}>
                {toggle.isPending ? <Spinner /> : null}
                Desactivar
              </button>
            </>
          ) : null
        }
      >
        {toggle.isError ? <FormAlert message={toggle.error.message} /> : null}
      </Dialog>
    </>
  );
}

function ResetPasswordForm({ user, onDone, onCancel }: { user: UserDTO; onDone: () => void; onCancel: () => void }) {
  const reset = useMutation({
    mutationFn: (password: string) => api(`/api/usuarios/${user.id}/password`, { method: "POST", json: { password } }),
    onSuccess: onDone,
  });
  const form = useForm({
    defaultValues: { password: "" },
    validators: { onChange: resetPasswordSchema },
    onSubmit: async ({ value }) => {
      await reset.mutateAsync(value.password).catch(() => {});
    },
  });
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
      <form.Field name="password">
        {(field) => (
          <PasswordField
            id="reset-password"
            label="Nueva contraseña"
            autoFocus
            value={field.state.value}
            onChange={field.handleChange}
            onBlur={field.handleBlur}
            error={field.state.meta.isTouched || form.state.submissionAttempts > 0 ? errorMessage(field.state.meta.errors) : undefined}
          />
        )}
      </form.Field>
      <FormAlert message={reset.error?.message} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancelar
        </button>
        <form.Subscribe selector={(s) => s.isSubmitting}>
          {(submitting) => (
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? <Spinner /> : null}
              Guardar contraseña
            </button>
          )}
        </form.Subscribe>
      </div>
    </form>
  );
}
