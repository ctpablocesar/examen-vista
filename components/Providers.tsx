"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { Brand } from "@/lib/brand-types";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (count, error) => {
          const status = (error as { status?: number }).status ?? 0;
          if (status >= 400 && status < 500) return false;
          return count < 2;
        },
      },
    },
  });
}

const BrandContext = createContext<Brand | null>(null);

export function Providers({ brand, children }: { brand: Brand; children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  // Señal de que la app ya es interactiva (la usan las pruebas E2E para no escribir antes de hidratar).
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <BrandContext value={brand}>{children}</BrandContext>
    </QueryClientProvider>
  );
}

/** Marca actual: inicia con la del servidor y se actualiza al invalidar ['settings']. */
export function useBrand(): Brand {
  const initial = useContext(BrandContext);
  if (!initial) throw new Error("useBrand debe usarse dentro de <Providers>");
  const { data } = useQuery({
    queryKey: queryKeys.settings(),
    queryFn: () => api<Brand>("/api/settings"),
    initialData: initial,
    staleTime: 5 * 60_000,
  });
  return data ?? initial;
}
