import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { RecetaDetail, RecetaDetailSkeleton } from "@/components/receta/RecetaDetail";
import { requirePageUser } from "@/lib/auth/session";
import { queryKeys } from "@/lib/query-keys";
import { getReceta } from "@/lib/recetas";

export const metadata: Metadata = { title: "Receta" };

async function DetailLoader({ params }: { params: PageProps<"/recetas/[id]">["params"] }) {
  const { id } = await params;
  await requirePageUser("receta:read");
  const receta = await getReceta(id);
  if (!receta) notFound();

  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.receta(id), receta);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <RecetaDetail id={id} />
    </HydrationBoundary>
  );
}

export default function RecetaPage({ params }: PageProps<"/recetas/[id]">) {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <Suspense fallback={<RecetaDetailSkeleton />}>
        <DetailLoader params={params} />
      </Suspense>
    </div>
  );
}
