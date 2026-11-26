import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { RecetaForm } from "@/components/receta/RecetaForm";

export const metadata: Metadata = { title: "Nueva receta" };

export default function NuevaRecetaPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <PageHeader title="Nueva receta" description="Llena el examen como en la hoja impresa. Al guardar podrás imprimirlo en A6." />
      <Suspense fallback={<div className="skeleton mx-auto aspect-[148/105] w-full max-w-[1175px]" />}>
        <RecetaForm mode="create" />
      </Suspense>
    </div>
  );
}
