import type { ReactNode } from "react";

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pt-7 pb-5 print:hidden">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-brand-text sm:text-[1.7rem]" style={{ fontStretch: "88%" }}>
          {title}
        </h1>
        {description ? <p className="mt-1 max-w-[65ch] text-[0.9375rem] text-brand-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
