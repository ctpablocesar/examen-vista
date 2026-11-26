import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { PrintSkeleton, PrintView } from "@/components/receta/PrintView";
import { requirePageUser } from "@/lib/auth/session";
import { queryKeys } from "@/lib/query-keys";
import { getReceta } from "@/lib/recetas";

export const metadata: Metadata = { title: "Imprimir examen" };

async function PrintLoader({ params }: { params: PageProps<"/recetas/[id]/imprimir">["params"] }) {
  const { id } = await params;
  await requirePageUser("receta:print");
  const receta = await getReceta(id);
  if (!receta) notFound();

  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.receta(id), receta);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PrintView id={id} />
    </HydrationBoundary>
  );
}

export default function PrintPage({ params }: PageProps<"/recetas/[id]/imprimir">) {
  return (
    <Suspense fallback={<PrintSkeleton />}>
      <PrintLoader params={params} />
    </Suspense>
  );
}
