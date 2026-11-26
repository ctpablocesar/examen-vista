"use client";

/* eslint-disable @next/next/no-img-element -- vista previa del logo subido */
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useForm, useStore } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SAMPLE_THEMES, WORDMARK_FONTS, type BrandColors, type WordmarkFont } from "@/brand.config";
import { BrandMark } from "@/components/BrandMark";
import { PageHeader } from "@/components/layout/PageHeader";
import { useBrand } from "@/components/Providers";
import { RecetaSheet } from "@/components/receta/RecetaSheet";
import { SheetViewport } from "@/components/receta/SheetViewport";
import { Dialog } from "@/components/ui/Dialog";
import { errorMessage, FormAlert, Spinner } from "@/components/ui/form";
import { AlertIcon, CheckIcon, PlusIcon, TrashIcon } from "@/components/ui/icons";
import { api, ApiError } from "@/lib/api-client";
import type { Brand } from "@/lib/brand-types";
import { queryKeys } from "@/lib/query-keys";
import { contrastChecks, isHex, normalizeHex, sanitizeColors, themeVariables } from "@/lib/theme";
import { WORDMARK_FONT_VARS } from "@/lib/wordmark";
import { settingsSchema, type SettingsInput } from "@/schemas/settings";
import { sampleReceta } from "./sample";

const COLOR_FIELDS: { key: keyof BrandColors; label: string; hint: string }[] = [
  { key: "primary", label: "Principal", hint: "Marco, etiquetas y botones" },
  { key: "primaryForeground", label: "Texto sobre principal", hint: "Letras de los botones" },
  { key: "accent", label: "Acento", hint: "Foco y resaltados" },
  { key: "background", label: "Fondo", hint: "Fondo de la aplicación" },
  { key: "surface", label: "Hoja y paneles", hint: "Papel en pantalla" },
  { key: "text", label: "Texto", hint: "Texto y valores capturados" },
  { key: "border", label: "Bordes", hint: "Separadores" },
  { key: "danger", label: "Error", hint: "Mensajes de error" },
  { key: "success", label: "Éxito", hint: "Confirmaciones" },
];

function toInput(b: Brand): SettingsInput {
  return {
    brand: { name: b.name, tagline: b.tagline, wordmarkFont: b.wordmarkFont, useWordmark: b.hasUploadedLogo ? b.useWordmark : false },
    colors: { ...b.colors },
    professional: { ...b.professional },
    micasOptions: [...b.micasOptions],
    printFooter: b.printFooter,
    printMode: b.printMode,
  };
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="border-t-[3px] border-double border-brand-primary pt-5 pb-8">
      <h2 className="text-lg font-bold text-brand-primary">{title}</h2>
      {description ? <p className="mt-1 max-w-[62ch] text-sm text-brand-muted">{description}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function ConfigForm() {
  const brand = useBrand();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [previewMode, setPreviewMode] = useState<"screen" | "print">("screen");
  const [previewSide, setPreviewSide] = useState<"front" | "back">("front");
  const fileRef = useRef<HTMLInputElement>(null);

  const applyBrand = (next: Brand, message: string) => {
    queryClient.setQueryData(queryKeys.settings(), next);
    void queryClient.invalidateQueries({ queryKey: queryKeys.settings() });
    router.refresh();
    setNotice(message);
  };

  const save = useMutation({
    mutationFn: (values: SettingsInput) => api<Brand>("/api/settings", { method: "PUT", json: values }),
    onSuccess: (next) => {
      setServerErrors({});
      form.reset(toInput(next));
      applyBrand(next, "Configuración guardada. Los cambios ya se ven en pantalla e impresión.");
    },
    onError: (e) => {
      if (e instanceof ApiError && e.fieldErrors) setServerErrors(e.fieldErrors);
    },
  });

  const uploadLogo = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append("file", file);
      return api<Brand>("/api/settings/logo", { method: "POST", body });
    },
    onSuccess: (next) => {
      form.setFieldValue("brand.useWordmark", false);
      applyBrand(next, "Logo actualizado.");
    },
  });

  const removeLogo = useMutation({
    mutationFn: () => api<Brand>("/api/settings/logo", { method: "DELETE" }),
    onSuccess: (next) => applyBrand(next, "Logo eliminado. Se usará el logotipo textual."),
  });

  const reset = useMutation({
    mutationFn: () => api<Brand>("/api/settings/reset", { method: "POST" }),
    onSuccess: (next) => {
      setConfirmReset(false);
      form.reset(toInput(next));
      applyBrand(next, "Se restablecieron los valores por defecto.");
    },
  });

  const defaults = useMemo(() => toInput(brand), [brand]);
  const form = useForm({
    defaultValues: defaults,
    validators: { onChange: settingsSchema },
    onSubmit: async ({ value }) => {
      setNotice(null);
      await save.mutateAsync(value).catch(() => {});
    },
  });

  const values = useStore(form.store, (s) => s.values);
  const attempts = useStore(form.store, (s) => s.submissionAttempts);
  const isDirty = useStore(form.store, (s) => s.isDirty);
  const isSubmitting = useStore(form.store, (s) => s.isSubmitting);

  const colors = useMemo(() => sanitizeColors(values.colors, brand.colors), [values.colors, brand.colors]);
  const checks = useMemo(() => contrastChecks(colors), [colors]);
  const failing = checks.filter((c) => !c.ok);

  const previewBrand: Brand = useMemo(
    () => ({
      ...brand,
      name: values.brand.name || brand.name,
      tagline: values.brand.tagline,
      wordmarkFont: values.brand.wordmarkFont,
      useWordmark: values.brand.useWordmark || !brand.logoUrl,
      colors,
      professional: { ...brand.professional, ...values.professional },
      micasOptions: values.micasOptions.filter((m) => m.trim()).length ? values.micasOptions.filter((m) => m.trim()) : brand.micasOptions,
      printFooter: values.printFooter,
      printMode: values.printMode,
    }),
    [brand, values, colors],
  );

  const previewStyle = useMemo(() => {
    const vars = themeVariables(colors, values.printMode) as Record<string, string>;
    if (previewMode === "print") {
      vars["--brand-primary"] = vars["--brand-print-primary"];
      vars["--brand-text"] = vars["--brand-print-ink"];
      vars["--brand-surface"] = "white";
    }
    return { ...vars, "--brand-wordmark-font": WORDMARK_FONT_VARS[values.brand.wordmarkFont] } as CSSProperties;
  }, [colors, values.printMode, values.brand.wordmarkFont, previewMode]);

  const sample = useMemo(() => sampleReceta(previewBrand.micasOptions[1] ?? previewBrand.micasOptions[0] ?? ""), [previewBrand.micasOptions]);

  const fieldError = (name: string, errors: readonly unknown[], touched: boolean) =>
    (touched || attempts > 0 ? errorMessage(errors) : undefined) ?? serverErrors[name];

  const text = (name: string, label: string, opts: { placeholder?: string; hint?: string; maxLength?: number } = {}) => (
    <form.Field name={name as never}>
      {(field) => {
        const error = fieldError(name, field.state.meta.errors, field.state.meta.isTouched);
        const id = `cfg-${name.replace(/\./g, "-")}`;
        return (
          <div>
            <label htmlFor={id} className="field-label">
              {label}
            </label>
            <input
              id={id}
              className="line-input"
              value={(field.state.value as unknown as string) ?? ""}
              onChange={(e) => field.handleChange(e.target.value as never)}
              onBlur={field.handleBlur}
              placeholder={opts.placeholder}
              maxLength={opts.maxLength}
              aria-invalid={Boolean(error)}
              aria-describedby={opts.hint ? `${id}-hint` : undefined}
            />
            {opts.hint ? (
              <p id={`${id}-hint`} className="mt-1 text-xs text-brand-muted">
                {opts.hint}
              </p>
            ) : null}
            {error ? <p className="field-error">{error}</p> : null}
          </div>
        );
      }}
    </form.Field>
  );

  function onPickFile(file: File | undefined) {
    uploadLogo.reset();
    if (file) uploadLogo.mutate(file);
  }

  const logoBusy = uploadLogo.isPending || removeLogo.isPending;

  return (
    <>
      <PageHeader
        title="Configuración de la óptica"
        description="Nombre, logo, colores y datos que aparecen en la pantalla y en la hoja impresa. Los cambios se aplican al guardar, sin tocar código."
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <form
          noValidate
          aria-label="Configuración"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void form.handleSubmit();
          }}
          className="min-w-0"
        >
          <Section title="Identidad" description="Así se presenta la óptica en el inicio de sesión, el encabezado y la hoja.">
            <div className="grid gap-5 sm:grid-cols-2">
              {text("brand.name", "Nombre de la óptica", { maxLength: 60 })}
              {text("brand.tagline", "Lema (opcional)", { maxLength: 80, placeholder: "Ej. Salud visual desde 1985" })}
            </div>

            <div className="mt-7">
              <p className="field-label">Logo</p>
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <div className="grid h-20 w-48 place-items-center border border-dashed border-brand-border bg-brand-surface p-2">
                  {brand.hasUploadedLogo && brand.logoUrl ? (
                    <img src={brand.logoUrl} alt="Logo actual" className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span className="text-xs text-brand-muted">Sin logo subido</span>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <input
                    ref={fileRef}
                    id="logo-file"
                    aria-label="Archivo del logo"
                    tabIndex={-1}
                    type="file"
                    accept="image/png,image/webp,image/svg+xml"
                    className="sr-only"
                    onChange={(e) => {
                      onPickFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => fileRef.current?.click()} disabled={logoBusy}>
                    {uploadLogo.isPending ? <Spinner /> : null}
                    {brand.hasUploadedLogo ? "Cambiar logo" : "Subir logo"}
                  </button>
                  {brand.hasUploadedLogo ? (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeLogo.mutate()} disabled={logoBusy}>
                      {removeLogo.isPending ? <Spinner /> : <TrashIcon size={15} />}
                      Quitar logo
                    </button>
                  ) : null}
                </div>
              </div>
              <p className="mt-2 text-xs text-brand-muted">PNG, WebP o SVG de hasta 1 MB. De preferencia horizontal y con fondo transparente.</p>
              <FormAlert message={uploadLogo.error?.message ?? removeLogo.error?.message} />
            </div>

            <form.Field name="brand.useWordmark">
              {(field) => (
                <label className={`mt-6 flex items-start gap-3 ${brand.hasUploadedLogo ? "cursor-pointer" : "opacity-70"}`}>
                  <input
                    type="checkbox"
                    className="mt-1 size-4 accent-[var(--brand-primary)]"
                    checked={!brand.hasUploadedLogo || field.state.value}
                    disabled={!brand.hasUploadedLogo}
                    onChange={(e) => field.handleChange(e.target.checked)}
                  />
                  <span>
                    <span className="font-semibold">Usar logotipo textual</span>
                    <span className="block text-sm text-brand-muted">
                      {brand.hasUploadedLogo ? "Muestra el nombre en letra manuscrita en lugar de la imagen." : "Sin logo subido se usa el nombre en letra manuscrita."}
                    </span>
                  </span>
                </label>
              )}
            </form.Field>

            <form.Field name="brand.wordmarkFont">
              {(field) => (
                <fieldset className="mt-5">
                  <legend className="field-label">Letra del logotipo textual</legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {(Object.keys(WORDMARK_FONTS) as WordmarkFont[]).map((font) => (
                      <label
                        key={font}
                        className={`flex cursor-pointer items-center gap-3 border px-3 py-2 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-accent ${
                          field.state.value === font ? "border-brand-primary bg-brand-tint" : "border-brand-border hover:border-brand-primary/60"
                        }`}
                      >
                        <input type="radio" name="wordmarkFont" className="sr-only" checked={field.state.value === font} onChange={() => field.handleChange(font)} />
                        <span className="min-w-0 flex-1 truncate text-2xl leading-tight text-brand-primary" style={{ fontFamily: `${WORDMARK_FONT_VARS[font]}, cursive` }}>
                          {values.brand.name || brand.name}
                        </span>
                        <span className="text-xs text-brand-muted">{WORDMARK_FONTS[font]}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </form.Field>
          </Section>

          <Section title="Datos del optometrista" description="Aparecen a la derecha del encabezado de la hoja impresa.">
            <div className="grid gap-5 sm:grid-cols-[8rem_minmax(0,1fr)]">
              {text("professional.title", "Título", { maxLength: 30, placeholder: "Lic. Opt." })}
              {text("professional.name", "Nombre", { maxLength: 80 })}
            </div>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              {text("professional.cedula", "Cédula profesional (opcional)", { maxLength: 30 })}
              {text("professional.phone", "Teléfono", { maxLength: 30 })}
              {text("professional.address", "Dirección", { maxLength: 100 })}
              {text("professional.city", "Ciudad", { maxLength: 60 })}
            </div>
          </Section>

          <Section title="Colores" description="Se aplican a toda la aplicación y a la hoja. Revisa el contraste para que todo se lea bien.">
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <span className="text-sm text-brand-muted">Partir de un tema:</span>
              {Object.entries(SAMPLE_THEMES).map(([key, theme]) => (
                <button
                  key={key}
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    for (const f of COLOR_FIELDS) form.setFieldValue(`colors.${f.key}`, theme.colors[f.key]);
                  }}
                >
                  <span className="flex" aria-hidden>
                    {(["primary", "background", "accent"] as const).map((c) => (
                      <span key={c} className="-ml-1 size-3.5 rounded-full border border-brand-surface first:ml-0" style={{ background: theme.colors[c] }} />
                    ))}
                  </span>
                  {theme.label}
                </button>
              ))}
            </div>

            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {COLOR_FIELDS.map((f) => (
                <form.Field key={f.key} name={`colors.${f.key}`}>
                  {(field) => {
                    const error = fieldError(`colors.${f.key}`, field.state.meta.errors, field.state.meta.isTouched);
                    const id = `cfg-color-${f.key}`;
                    const valid = isHex(field.state.value);
                    return (
                      <div className="flex items-end gap-3">
                        <input
                          type="color"
                          aria-label={`${f.label}: selector`}
                          className="h-10 w-11 shrink-0 cursor-pointer border border-brand-border bg-brand-surface p-0.5"
                          value={valid ? normalizeHex(field.state.value).toLowerCase() : "#000000"}
                          onChange={(e) => field.handleChange(e.target.value.toUpperCase())}
                        />
                        <div className="min-w-0 flex-1">
                          <label htmlFor={id} className="field-label">
                            {f.label}
                          </label>
                          <input
                            id={id}
                            className="line-input font-medium uppercase tabular-nums"
                            value={field.state.value}
                            maxLength={7}
                            spellCheck={false}
                            onChange={(e) => field.handleChange(e.target.value)}
                            onBlur={field.handleBlur}
                            aria-invalid={Boolean(error)}
                            aria-describedby={`${id}-hint`}
                          />
                          <p id={`${id}-hint`} className="mt-0.5 text-xs text-brand-muted">
                            {f.hint}
                          </p>
                          {error ? <p className="field-error">{error}</p> : null}
                        </div>
                      </div>
                    );
                  }}
                </form.Field>
              ))}
            </div>

            <div className="mt-6 border border-brand-border bg-brand-surface p-4" aria-live="polite">
              <p className={`flex items-center gap-2 font-semibold ${failing.length ? "text-brand-danger" : "text-brand-success"}`}>
                {failing.length ? <AlertIcon size={18} /> : <CheckIcon size={18} />}
                {failing.length
                  ? `${failing.length} ${failing.length === 1 ? "combinación no cumple" : "combinaciones no cumplen"} el contraste WCAG AA`
                  : "Todas las combinaciones cumplen el contraste WCAG AA"}
              </p>
              <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                {checks.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 border-b border-brand-border/60 pb-1">
                    <span>{c.label}</span>
                    <span className={`tabular-nums font-semibold ${c.ok ? "text-brand-success" : "text-brand-danger"}`}>
                      {c.ratio.toFixed(1)}:1 {c.ok ? "" : `(mín. ${c.min})`}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-brand-muted">
                En la impresión a color el principal se oscurece automáticamente si no contrasta lo suficiente con el papel blanco.
              </p>
            </div>
          </Section>

          <Section title="Catálogo de micas" description="Opciones con círculo en la hoja. El orden aquí es el orden impreso (máximo 12).">
            <form.Field name="micasOptions" mode="array">
              {(field) => {
                const listError = fieldError("micasOptions", field.state.meta.errors, true);
                return (
                  <div>
                    <ol className="space-y-2">
                      {field.state.value.map((_, i) => (
                        <form.Field key={i} name={`micasOptions[${i}]`}>
                          {(sub) => {
                            const error = fieldError(`micasOptions.${i}`, sub.state.meta.errors, sub.state.meta.isTouched);
                            return (
                              <li className="flex items-end gap-2">
                                <span className="w-6 pb-2 text-right text-sm tabular-nums text-brand-muted">{i + 1}</span>
                                <div className="min-w-0 flex-1">
                                  <input
                                    aria-label={`Opción de micas ${i + 1}`}
                                    className="line-input uppercase"
                                    value={sub.state.value}
                                    maxLength={40}
                                    onChange={(e) => sub.handleChange(e.target.value.toUpperCase())}
                                    onBlur={sub.handleBlur}
                                    aria-invalid={Boolean(error)}
                                  />
                                  {error ? <p className="field-error">{error}</p> : null}
                                </div>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm px-2"
                                  aria-label={`Subir opción ${i + 1}`}
                                  disabled={i === 0}
                                  onClick={() => field.moveValue(i, i - 1)}
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm px-2"
                                  aria-label={`Bajar opción ${i + 1}`}
                                  disabled={i === field.state.value.length - 1}
                                  onClick={() => field.moveValue(i, i + 1)}
                                >
                                  ↓
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm px-2 text-brand-danger"
                                  aria-label={`Quitar opción ${i + 1}`}
                                  disabled={field.state.value.length <= 1}
                                  onClick={() => field.removeValue(i)}
                                >
                                  <TrashIcon size={15} />
                                </button>
                              </li>
                            );
                          }}
                        </form.Field>
                      ))}
                    </ol>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm mt-3"
                      onClick={() => field.pushValue("")}
                      disabled={field.state.value.length >= 12}
                    >
                      <PlusIcon size={15} />
                      Agregar opción
                    </button>
                    {listError ? <p className="field-error">{listError}</p> : null}
                    <p className="mt-2 text-xs text-brand-muted">Las recetas guardadas conservan su mica aunque la quites del catálogo.</p>
                  </div>
                );
              }}
            </form.Field>
          </Section>

          <Section title="Impresión" description="Cómo sale la hoja A6 en la impresora.">
            <form.Field name="printMode">
              {(field) => (
                <fieldset>
                  <legend className="field-label">Tinta</legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        { value: "color", title: "A color", desc: "Marco y etiquetas con el color principal." },
                        { value: "mono", title: "Monocromo", desc: "Todo en tinta negra, para impresoras sin color." },
                      ] as const
                    ).map((o) => (
                      <label
                        key={o.value}
                        className={`flex cursor-pointer gap-3 border p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-accent ${
                          field.state.value === o.value ? "border-brand-primary bg-brand-tint" : "border-brand-border hover:border-brand-primary/60"
                        }`}
                      >
                        <input
                          type="radio"
                          name="printMode"
                          className="mt-1 accent-[var(--brand-primary)]"
                          checked={field.state.value === o.value}
                          onChange={() => {
                            field.handleChange(o.value);
                            setPreviewMode("print");
                          }}
                        />
                        <span>
                          <span className="block font-semibold">{o.title}</span>
                          <span className="block text-xs text-brand-muted">{o.desc}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </form.Field>
            <div className="mt-5">{text("printFooter", "Pie de la hoja (opcional)", { maxLength: 120, hint: "Texto pequeño al pie del reverso. Ej. horario o redes sociales." })}</div>
          </Section>

          <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-brand-border bg-brand-bg/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
            <button type="button" className="btn btn-ghost text-brand-danger" onClick={() => setConfirmReset(true)}>
              Restablecer valores por defecto
            </button>
            <div className="ml-auto flex items-center gap-3">
              {isDirty ? <span className="text-sm text-brand-muted">Cambios sin guardar</span> : null}
              <button type="submit" className="btn btn-primary" disabled={isSubmitting || (!isDirty && !save.isError)}>
                {isSubmitting ? <Spinner /> : <CheckIcon size={17} />}
                Guardar configuración
              </button>
            </div>
            <div className="w-full empty:hidden">
              <FormAlert tone="success" message={notice} />
              <FormAlert message={save.error && !(save.error instanceof ApiError && save.error.fieldErrors) ? save.error.message : attempts > 0 && Object.keys(serverErrors).length ? "Revisa los campos marcados" : null} />
            </div>
          </div>
        </form>

        {/* Vista previa en vivo */}
        <aside aria-label="Vista previa" className="mt-8 min-w-0 lg:mt-0">
          <div className="lg:sticky lg:top-24">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-brand-primary">Vista previa</h2>
              <div className="flex gap-2">
                <div className="inline-flex border border-brand-border bg-brand-surface p-0.5" role="group" aria-label="Medio">
                  {(["screen", "print"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={previewMode === m}
                      onClick={() => setPreviewMode(m)}
                      className={`min-h-8 px-3 text-sm font-semibold ${previewMode === m ? "bg-brand-primary text-brand-primary-fg" : "text-brand-primary hover:bg-brand-tint"}`}
                    >
                      {m === "screen" ? "Pantalla" : "Impresión"}
                    </button>
                  ))}
                </div>
                <div className="inline-flex border border-brand-border bg-brand-surface p-0.5" role="group" aria-label="Cara">
                  {(["front", "back"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={previewSide === s}
                      onClick={() => setPreviewSide(s)}
                      className={`min-h-8 px-3 text-sm font-semibold ${previewSide === s ? "bg-brand-primary text-brand-primary-fg" : "text-brand-primary hover:bg-brand-tint"}`}
                    >
                      {s === "front" ? "Frente" : "Reverso"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div style={previewStyle} className="mt-4 overflow-hidden border border-brand-border" data-preview={previewMode}>
              {previewMode === "screen" ? (
                <div className="bg-brand-bg">
                  <div className="double-rule flex items-center gap-3 bg-brand-surface px-4 py-2.5">
                    <span className="flex h-9 items-center">
                      <BrandMark brand={previewBrand} size={1.5} unit="rem" showTagline={false} imgClassName="max-h-9 max-w-36" />
                    </span>
                    <span className="ml-auto text-sm font-medium text-brand-primary">Historial</span>
                    <span className="btn btn-primary btn-sm pointer-events-none">Nueva receta</span>
                  </div>
                  <div className="flex flex-wrap items-end gap-3 px-4 pt-3 text-brand-text">
                    <div className="min-w-40 flex-1">
                      <span className="field-label">Buscar</span>
                      <span className="line-input block text-sm text-brand-muted">García</span>
                    </div>
                    <span className="btn btn-outline btn-sm pointer-events-none">Imprimir</span>
                    <span className="text-sm text-brand-danger">Error</span>
                    <span className="text-sm text-brand-success">Guardado</span>
                  </div>
                </div>
              ) : null}
              <div className={previewMode === "print" ? "bg-[color-mix(in_oklab,var(--brand-text)_8%,white)] p-4" : "bg-brand-bg p-4"}>
                <SheetViewport max={1.4}>
                  <RecetaSheet mode="readonly" brand={previewBrand} values={sample} sides={previewSide} />
                </SheetViewport>
              </div>
            </div>
            <p className="mt-2 text-xs text-brand-muted">
              {previewMode === "print"
                ? values.printMode === "mono"
                  ? "Así saldrá en una impresora monocromo (tinta negra)."
                  : "Así saldrá impresa a color sobre papel blanco."
                : "Así se verá en pantalla."}{" "}
              La vista previa se actualiza mientras editas; guarda para aplicarlo a todo el sistema.
            </p>
          </div>
        </aside>
      </div>

      <Dialog
        open={confirmReset}
        onClose={() => !reset.isPending && setConfirmReset(false)}
        title="¿Restablecer la configuración?"
        description="Se usarán de nuevo el nombre, los datos, los colores y las micas de brand.config.ts, y se quitará el logo subido."
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(false)} data-autofocus disabled={reset.isPending}>
              Cancelar
            </button>
            <button type="button" className="btn btn-danger-solid" onClick={() => reset.mutate()} disabled={reset.isPending}>
              {reset.isPending ? <Spinner /> : null}
              Restablecer
            </button>
          </>
        }
      >
        <FormAlert message={reset.error?.message} />
      </Dialog>
    </>
  );
}
