import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { RecetasTable } from "@/components/recetas/RecetasTable";
import { PlusIcon } from "@/components/ui/icons";

export const metadata: Metadata = { title: "Historial" };

export default function RecetasPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
      <PageHeader
        title="Historial de recetas"
        description="Busca un examen por nombre del paciente, teléfono o fecha. Desde aquí puedes verlo o imprimirlo."
        actions={
          <Link href="/recetas/nueva" className="btn btn-primary sm:hidden">
            <PlusIcon size={17} />
            Nueva receta
          </Link>
        }
      />
      <Suspense fallback={<div className="skeleton h-64 w-full" />}>
        <RecetasTable />
      </Suspense>
    </div>
  );
}
