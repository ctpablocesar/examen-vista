export type RecetasFilters = {
  search: string;
  from: string;
  to: string;
  page: number;
  pageSize: number;
};

export const queryKeys = {
  recetas: () => ["recetas"] as const,
  recetasList: (filters: RecetasFilters) => ["recetas", filters] as const,
  receta: (id: string) => ["receta", id] as const,
  usuarios: () => ["usuarios"] as const,
  settings: () => ["settings"] as const,
  me: () => ["me"] as const,
};
