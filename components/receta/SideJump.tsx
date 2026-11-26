"use client";

import { useEffect, useState } from "react";

/** Selector "Frente / Reverso" que lleva a cada cara de la hoja. */
export function SideJump({ backErrors = 0 }: { backErrors?: number }) {
  const [active, setActive] = useState<"frente" | "reverso">("frente");

  useEffect(() => {
    const back = document.getElementById("reverso");
    if (!back) return;
    const observer = new IntersectionObserver(
      ([entry]) => setActive(entry.isIntersecting && entry.intersectionRatio > 0.35 ? "reverso" : "frente"),
      { threshold: [0, 0.35, 0.6, 1] },
    );
    observer.observe(back);
    return () => observer.disconnect();
  }, []);

  const go = (id: "frente" | "reverso") => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActive(id);
  };

  return (
    <nav aria-label="Caras de la hoja" className="inline-flex border border-brand-border bg-brand-surface p-0.5">
      {(["frente", "reverso"] as const).map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => go(id)}
          aria-current={active === id ? "true" : undefined}
          className={`relative inline-flex min-h-8 items-center gap-1.5 px-3 text-sm font-semibold transition-colors ${
            active === id ? "bg-brand-primary text-brand-primary-fg" : "text-brand-primary hover:bg-brand-tint"
          }`}
        >
          {id === "frente" ? "Frente" : "Reverso"}
          {id === "reverso" && backErrors > 0 ? (
            <span className="inline-grid min-w-4.5 place-items-center rounded-full bg-brand-danger px-1 text-[0.7rem] leading-4.5 text-brand-surface">
              {backErrors}
              <span className="sr-only"> errores</span>
            </span>
          ) : null}
        </button>
      ))}
    </nav>
  );
}
