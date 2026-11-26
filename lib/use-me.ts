"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import type { Role } from "@/lib/permissions";

export type Me = { id: string; name: string; username: string; role: Role };

export function useMe() {
  return useQuery({
    queryKey: queryKeys.me(),
    queryFn: () => api<{ user: Me }>("/api/auth/me"),
    select: (d) => d.user,
    staleTime: 5 * 60_000,
  });
}
