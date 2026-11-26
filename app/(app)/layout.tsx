import { Suspense } from "react";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { AppHeader, AppHeaderFallback } from "@/components/layout/AppHeader";
import { requirePageUser } from "@/lib/auth/session";
import { queryKeys } from "@/lib/query-keys";

async function SessionHeader() {
  const user = await requirePageUser();
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKeys.me(), { user });
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <AppHeader user={user} />
    </HydrationBoundary>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Suspense fallback={<AppHeaderFallback />}>
        <SessionHeader />
      </Suspense>
      <main id="contenido" className="flex-1">
        {children}
      </main>
    </div>
  );
}
