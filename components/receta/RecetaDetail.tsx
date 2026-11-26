"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/PageHeader";
import { useBrand } from "@/components/Providers";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert, Spinner } from "@/components/ui/form";
import { ArrowLeftIcon, PencilIcon, PrinterIcon, TrashIcon } from "@/components/ui/icons";
import { api } from "@/lib/api-client";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { useMe } from "@/lib/use-me";
import { formatFecha, type RecetaDTO } from "@/schemas/receta";
import { PrintTip } from "./PrintTip";
import { RecetaForm } from "./RecetaForm";
import { RecetaSheet } from "./RecetaSheet";
import { SheetViewport } from "./SheetViewport";
import { SideJump } from "./SideJump";

const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export function RecetaDetail({ id }: { id: string }) {
  const brand = useBrand();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { data: receta, isError, error, refetch } = useQuery({
    queryKey: queryKeys.receta(id),
    queryFn: () => api<RecetaDTO>(`/api/recetas/${id}`),
  });

  const remove = useMutation({
    mutationFn: () => api(`/api/recetas/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: queryKeys.receta(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.recetas() });
      router.replace("/recetas");
    },
  });

  const canEdit = can(me?.role, "receta:update");
  const canDelete = can(me?.role, "receta:delete");

  if (isError) {
    return (
      <div role="alert" className="panel mx-auto mt-10 max-w-md p-6 text-center">
        <p className="font-semibold text-brand-danger">{error.message}</p>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" className="btn btn-outline" onClick={() => void refetch()}>
            Reintentar
          </button>
          <Link href="/recetas" className="btn btn-ghost">
            Ir al historial
          </Link>
        </div>
      </div>
    );
  }
  if (!receta) return <RecetaDetailSkeleton />;

  if (editing && canEdit) {
    return (
      <>
        <PageHeader title={`Editar receta de ${receta.nombre}`} description="Los cambios quedan registrados con tu usuario." />
        <RecetaForm
          mode="update"
          initial={receta}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            window.scrollTo({ top: 0 });
          }}
        />
      </>
    );
  }

  const printHref = `/recetas/${id}/imprimir?from=${encodeURIComponent(`/recetas/${id}`)}`;

  return (
    <>
      <div className="pt-5 print:hidden">
        <Link href="/recetas" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-primary hover:underline">
          <ArrowLeftIcon size={16} />
          Historial
        </Link>
      </div>
      <PageHeader
        title={receta.nombre}
        description={
          <>
            Examen del {formatFecha(receta.fecha)}
            {receta.createdBy ? `, capturado por ${receta.createdBy.name}` : ""}.
            {receta.updatedAt !== receta.createdAt ? ` Última modificación: ${dateTime(receta.updatedAt)}.` : ""}
          </>
        }
        actions={
          <>
            {canDelete ? (
              <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
                <TrashIcon size={17} />
                Eliminar
              </button>
            ) : null}
            {canEdit ? (
              <button type="button" className="btn btn-outline" onClick={() => setEditing(true)}>
                <PencilIcon size={17} />
                Editar
              </button>
            ) : null}
            <Link href={printHref} className="btn btn-primary">
              <PrinterIcon size={17} />
              Imprimir
            </Link>
          </>
        }
      />

      <div className="sticky top-16 z-20 -mx-4 mb-5 flex flex-wrap items-center gap-3 border-b border-brand-border bg-brand-bg/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 print:hidden">
        <SideJump />
        <PrintTip className="ml-auto hidden py-1.5 text-xs lg:flex" />
      </div>

      <SheetViewport>
        <div className="flex flex-col items-center gap-8 pb-4 print:gap-0 print:p-0">
          <div id="frente" className="scroll-mt-36">
            <RecetaSheet mode="readonly" brand={brand} values={receta} sides="front" />
          </div>
          <div id="reverso" className="scroll-mt-36">
            <RecetaSheet mode="readonly" brand={brand} values={receta} sides="back" />
          </div>
        </div>
      </SheetViewport>

      <Dialog
        open={confirmDelete}
        onClose={() => !remove.isPending && setConfirmDelete(false)}
        title="¿Eliminar esta receta?"
        description={`Se borrará el examen de ${receta.nombre} del ${formatFecha(receta.fecha)}. Esta acción no se puede deshacer.`}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)} disabled={remove.isPending} data-autofocus>
              Conservar
            </button>
            <button
              type="button"
              className="btn btn-danger-solid"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
            >
              {remove.isPending ? <Spinner /> : <TrashIcon size={17} />}
              Eliminar receta
            </button>
          </>
        }
      >
        <FormAlert message={remove.error?.message} />
      </Dialog>
    </>
  );
}

export function RecetaDetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Cargando receta">
      <div className="pt-7 pb-5">
        <div className="skeleton h-4 w-24" />
        <div className="skeleton mt-4 h-8 w-72 max-w-full" />
        <div className="skeleton mt-2 h-4 w-96 max-w-full" />
      </div>
      <div className="skeleton mx-auto aspect-[148/105] w-full max-w-[1175px]" />
    </div>
  );
}
