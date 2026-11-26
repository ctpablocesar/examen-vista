"use client";

import { useEffect, useRef, type ReactNode } from "react";

type Props = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  labelledBy?: string;
};

/** Diálogo modal nativo (<dialog>): atrapa el foco y cierra con Esc. */
export function Dialog({ open, onClose, title, description, children, footer, className = "" }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      // Foco explícito en la acción indicada (data-autofocus), no en el primer elemento por casualidad.
      el.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && el.open) el.close();
    // Al desmontar u ocultar la página (Next conserva rutas anteriores en <Activity>),
    // un <dialog> modal seguiría en la capa superior bloqueando toda la pantalla.
    return () => {
      if (el.open) el.close();
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      aria-describedby={description ? "dialog-desc" : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`m-auto w-[min(32rem,calc(100vw-2rem))] border-0 bg-transparent p-0 text-brand-text backdrop:bg-[color-mix(in_oklab,var(--brand-text)_45%,transparent)] backdrop:backdrop-blur-[2px] open:animate-rise ${className}`}
    >
      {open ? (
        <div className="border-[3px] border-double border-brand-primary bg-brand-surface p-1">
          <div className="border border-brand-primary/30 px-6 pt-5 pb-6">
            <h2 id="dialog-title" className="text-lg font-bold text-brand-primary">
              {title}
            </h2>
            {description ? (
              <div id="dialog-desc" className="mt-1.5 text-[0.9375rem] text-brand-muted">
                {description}
              </div>
            ) : null}
            {children ? <div className="mt-4">{children}</div> : null}
            {footer ? <div className="mt-6 flex flex-wrap items-center gap-2">{footer}</div> : null}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
