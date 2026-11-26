"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm, useStore } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useBrand } from "@/components/Providers";
import { AlertIcon, CheckIcon } from "@/components/ui/icons";
import { errorMessage, Spinner } from "@/components/ui/form";
import { api, ApiError } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { useMe } from "@/lib/use-me";
import { emptyReceta, recetaSchema, type RecetaDTO, type RecetaInput } from "@/schemas/receta";
import { BACK_FIELDS, FIELD_LABELS } from "./field-labels";
import { RecetaSheet } from "./RecetaSheet";
import { SaveDialog } from "./SaveDialog";
import { fieldId, type SheetBinder } from "./sheet-context";
import { SheetViewport } from "./SheetViewport";
import { SideJump } from "./SideJump";

type Props =
  | { mode: "create"; initial?: undefined; onCancel?: undefined; onSaved?: undefined }
  | { mode: "update"; initial: RecetaDTO; onCancel: () => void; onSaved: (receta: RecetaDTO) => void };

function toInput(r: RecetaDTO): RecetaInput {
  return {
    fecha: r.fecha,
    nombre: r.nombre,
    tel: r.tel,
    avSC: r.avSC,
    rxAnterior: r.rxAnterior,
    rx: r.rx,
    di: r.di,
    alturaBif: r.alturaBif,
    micas: r.micas,
    avCC: r.avCC,
    queratometrias: r.queratometrias,
    observaciones: r.observaciones,
    hipertenso: r.hipertenso,
    diabetico: r.diabetico,
    otros: r.otros,
    edad: r.edad,
    ocupacion: r.ocupacion,
    reviso: r.reviso,
  };
}

export function RecetaForm({ mode, initial, onCancel, onSaved }: Props) {
  const brand = useBrand();
  const me = useMe();
  const queryClient = useQueryClient();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);

  const defaults = useMemo(
    () => (initial ? toInput(initial) : emptyReceta({ reviso: me.data?.name ?? "" })),
    // Los valores iniciales sólo se calculan al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const save = useMutation({
    mutationFn: (values: RecetaInput) =>
      mode === "create"
        ? api<{ id: string }>("/api/recetas", { method: "POST", json: values })
        : api<RecetaDTO>(`/api/recetas/${initial.id}`, { method: "PUT", json: values }),
    onSuccess: (data) => {
      setServerErrors({});
      void queryClient.invalidateQueries({ queryKey: queryKeys.recetas() });
      if (mode === "update") {
        const receta = data as RecetaDTO;
        queryClient.setQueryData(queryKeys.receta(receta.id), receta);
        setSavedId(receta.id);
        form.reset(toInput(receta));
      } else {
        setSavedId((data as { id: string }).id);
      }
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fieldErrors) setServerErrors(error.fieldErrors);
    },
  });

  const form = useForm({
    defaultValues: defaults,
    validators: { onChange: recetaSchema },
    onSubmit: async ({ value }) => {
      await save.mutateAsync(value).catch(() => {});
    },
    onSubmitInvalid: () => {
      requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    },
  });

  // "Revisó" con el usuario logueado cuando la sesión llega después del primer render.
  useEffect(() => {
    if (mode !== "create" || !me.data?.name) return;
    const meta = form.getFieldMeta("reviso");
    if (!form.getFieldValue("reviso") && !meta?.isDirty) form.setFieldValue("reviso", me.data.name, { dontUpdateMeta: true });
  }, [me.data?.name, mode, form]);

  const attempts = useStore(form.store, (s) => s.submissionAttempts);
  const isDirty = useStore(form.store, (s) => s.isDirty);
  const isSubmitting = useStore(form.store, (s) => s.isSubmitting);
  const fieldMeta = useStore(form.store, (s) => s.fieldMeta);

  // Aviso al salir con cambios sin guardar.
  useEffect(() => {
    if (!isDirty || savedId) return;
    const handler = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty, savedId]);

  // Ctrl/Cmd + S para guardar.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void form.handleSubmit();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [form]);

  const clearServerError = useCallback((name: string) => {
    setServerErrors((prev) => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  }, []);

  const bind: SheetBinder = useCallback(
    (name, render) => (
      <form.Field name={name as never}>
        {(field) => {
          const touched = field.state.meta.isTouched || attempts > 0;
          const clientError = touched ? errorMessage(field.state.meta.errors) : undefined;
          return render({
            value: (field.state.value as unknown as string) ?? "",
            onChange: (v) => {
              field.handleChange(v as never);
              clearServerError(name);
            },
            onBlur: field.handleBlur,
            error: clientError ?? serverErrors[name],
          });
        }}
      </form.Field>
    ),
    [form, attempts, serverErrors, clearServerError],
  );

  const errorList = useMemo(() => {
    if (attempts === 0 && Object.keys(serverErrors).length === 0) return [];
    const list: { name: string; message: string }[] = [];
    const meta = fieldMeta as Record<string, { errors?: unknown[] } | undefined>;
    for (const name of Object.keys(FIELD_LABELS)) {
      const message = errorMessage(meta[name]?.errors) ?? serverErrors[name];
      if (message) list.push({ name, message });
    }
    return list;
  }, [attempts, fieldMeta, serverErrors]);

  const backErrors = errorList.filter((e) => BACK_FIELDS.has(e.name)).length;
  const generalError = save.error && !(save.error instanceof ApiError && save.error.fieldErrors) ? save.error.message : null;

  function focusField(name: string) {
    const el = document.getElementById(fieldId(name)) ?? document.querySelector<HTMLElement>(`[name="${name}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.focus({ preventScroll: true });
  }

  function startNew() {
    setSavedId(null);
    save.reset();
    form.reset(emptyReceta({ reviso: me.data?.name ?? "" }));
    window.scrollTo({ top: 0, behavior: "smooth" });
    requestAnimationFrame(() => document.getElementById(fieldId("nombre"))?.focus({ preventScroll: true }));
  }

  return (
    <form
      noValidate
      aria-label={mode === "create" ? "Nueva receta" : "Editar receta"}
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <div ref={topRef} className="scroll-mt-24" />

      <div className="sticky top-16 z-20 -mx-4 mb-5 flex flex-wrap items-center gap-3 border-b border-brand-border bg-brand-bg/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 print:hidden">
        <SideJump backErrors={backErrors} />
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden text-xs text-brand-muted lg:inline" aria-live="polite">
            {isDirty ? "Cambios sin guardar" : mode === "update" ? "Sin cambios" : ""}
          </span>
          {mode === "update" ? (
            <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={isSubmitting}>
              Cancelar
            </button>
          ) : null}
          <button type="submit" className="btn btn-primary min-w-36" disabled={isSubmitting}>
            {isSubmitting ? <Spinner /> : <CheckIcon size={17} />}
            {isSubmitting ? "Guardando…" : mode === "create" ? "Guardar receta" : "Guardar cambios"}
          </button>
        </div>
      </div>

      {errorList.length > 0 || generalError ? (
        <div role="alert" className="mb-5 border-l-4 border-brand-danger bg-brand-surface px-4 py-3">
          <p className="flex items-center gap-2 font-semibold text-brand-danger">
            <AlertIcon size={18} />
            {generalError ?? (errorList.length === 1 ? "Corrige 1 campo antes de guardar" : `Corrige ${errorList.length} campos antes de guardar`)}
          </p>
          {errorList.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {errorList.map((e) => (
                <li key={e.name}>
                  <button type="button" className="text-left underline decoration-brand-danger/40 underline-offset-2 hover:decoration-brand-danger" onClick={() => focusField(e.name)}>
                    <span className="font-semibold">{FIELD_LABELS[e.name]}</span>: {e.message}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <SheetViewport>
        <div className="flex flex-col items-center gap-8 pb-4">
          <div id="frente" className="scroll-mt-36">
            <RecetaSheet mode="edit" brand={brand} bind={bind} sides="front" />
          </div>
          <div id="reverso" className="scroll-mt-36">
            <RecetaSheet mode="edit" brand={brand} bind={bind} sides="back" />
          </div>
        </div>
      </SheetViewport>

      <p className="mt-3 text-center text-xs text-brand-muted print:hidden">
        Graduación con signo y decimales (−1.25, +0.50). Eje de 0 a 180. Guarda con Ctrl+S.
      </p>

      <SaveDialog
        open={Boolean(savedId)}
        recetaId={savedId}
        mode={mode}
        onNew={startNew}
        onView={() => {
          if (mode === "update" && savedId) onSaved?.(queryClient.getQueryData<RecetaDTO>(queryKeys.receta(savedId))!);
        }}
      />
    </form>
  );
}
