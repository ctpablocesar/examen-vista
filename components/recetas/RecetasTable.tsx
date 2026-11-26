"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  columnFilteringFeature,
  createColumnHelper,
  rowPaginationFeature,
  tableFeatures,
  useTable,
  type PaginationState,
} from "@tanstack/react-table";
import { EyeIcon, PlusIcon, PrinterIcon, SearchIcon } from "@/components/ui/icons";
import { api } from "@/lib/api-client";
import { queryKeys, type RecetasFilters } from "@/lib/query-keys";
import { pageFromParam } from "@/lib/pagination";
import { useDebounced } from "@/lib/use-debounced";
import { formatFecha, type Paginated, type RecetaListItem } from "@/schemas/receta";

const features = tableFeatures({
  rowPaginationFeature,
  columnFilteringFeature,
  columnMeta: {} as { className?: string; headClassName?: string },
});

const helper = createColumnHelper<typeof features, RecetaListItem>();

const columns = helper.columns([
  helper.accessor("fecha", {
    header: "Fecha",
    cell: (info) => <span className="whitespace-nowrap tabular-nums">{formatFecha(info.getValue())}</span>,
    meta: { className: "w-28" },
  }),
  helper.accessor("nombre", {
    header: "Paciente",
    cell: (info) => {
      const r = info.row.original;
      return (
        <div className="min-w-0">
          <Link
            href={`/recetas/${r.id}`}
            className="font-semibold text-brand-text decoration-brand-primary/40 underline-offset-[3px] hover:text-brand-primary hover:underline"
          >
            {r.nombre}
          </Link>
          <p className="mt-0.5 text-xs text-brand-muted md:hidden">
            {[r.tel, r.edad ? `${r.edad} años` : ""].filter(Boolean).join(", ")}
          </p>
        </div>
      );
    },
  }),
  helper.accessor("tel", {
    header: "Teléfono",
    cell: (info) => <span className="whitespace-nowrap tabular-nums">{info.getValue() || "—"}</span>,
    meta: { className: "hidden md:table-cell" },
  }),
  helper.accessor("edad", {
    header: "Edad",
    cell: (info) => <span className="tabular-nums">{info.getValue() || "—"}</span>,
    meta: { className: "hidden lg:table-cell w-16" },
  }),
  helper.accessor("micas", {
    header: "Micas",
    cell: (info) => <span className="text-[0.8125rem] uppercase tracking-wide" style={{ fontStretch: "85%" }}>{info.getValue() || "—"}</span>,
    meta: { className: "hidden lg:table-cell" },
  }),
  helper.accessor("createdBy", {
    header: "Capturó",
    cell: (info) => <span className="text-brand-muted">{info.getValue() || "—"}</span>,
    meta: { className: "hidden xl:table-cell" },
  }),
  helper.display({
    id: "acciones",
    header: () => <span className="sr-only">Acciones</span>,
    cell: (info) => {
      const r = info.row.original;
      return (
        <div className="flex justify-end gap-1">
          <Link href={`/recetas/${r.id}`} className="btn btn-ghost btn-sm" aria-label={`Ver receta de ${r.nombre}`}>
            <EyeIcon size={16} />
            <span className="hidden sm:inline">Ver</span>
          </Link>
          <Link
            href={`/recetas/${r.id}/imprimir?from=${encodeURIComponent("/recetas")}`}
            className="btn btn-outline btn-sm"
            aria-label={`Imprimir examen de ${r.nombre}`}
          >
            <PrinterIcon size={16} />
            <span className="hidden sm:inline">Imprimir</span>
          </Link>
        </div>
      );
    },
    meta: { className: "w-px whitespace-nowrap" },
  }),
]);

const emptyRows: RecetaListItem[] = [];
const PAGE_SIZES = [10, 20, 50];

export function RecetasTable() {
  const params = useSearchParams();
  const [search, setSearch] = useState(() => params.get("q") ?? "");
  const [from, setFrom] = useState(() => params.get("desde") ?? "");
  const [to, setTo] = useState(() => params.get("hasta") ?? "");
  const [pagination, setPagination] = useState<PaginationState>(() => ({
    pageIndex: pageFromParam(params.get("p")) - 1,
    pageSize: PAGE_SIZES.includes(Number(params.get("n"))) ? Number(params.get("n")) : 20,
  }));

  const debouncedSearch = useDebounced(search.trim(), 300);

  const filters: RecetasFilters = useMemo(
    () => ({ search: debouncedSearch, from, to, page: pagination.pageIndex + 1, pageSize: pagination.pageSize }),
    [debouncedSearch, from, to, pagination],
  );

  // Mantiene los filtros en la URL para que "Regresar" los conserve.
  useEffect(() => {
    const sp = new URLSearchParams();
    if (filters.search) sp.set("q", filters.search);
    if (filters.from) sp.set("desde", filters.from);
    if (filters.to) sp.set("hasta", filters.to);
    if (filters.page > 1) sp.set("p", String(filters.page));
    if (filters.pageSize !== 20) sp.set("n", String(filters.pageSize));
    const qs = sp.toString();
    window.history.replaceState(null, "", qs ? `/recetas?${qs}` : "/recetas");
  }, [filters]);

  const invalidRange = Boolean(from && to && from > to);

  const query = useQuery({
    queryKey: queryKeys.recetasList(filters),
    enabled: !invalidRange,
    queryFn: ({ signal }) => {
      const sp = new URLSearchParams({
        search: filters.search,
        from: filters.from,
        to: filters.to,
        page: String(filters.page),
        pageSize: String(filters.pageSize),
      });
      return api<Paginated<RecetaListItem>>(`/api/recetas?${sp}`, { signal });
    },
    placeholderData: keepPreviousData,
  });

  const table = useTable({
    features,
    columns,
    data: query.data?.items ?? emptyRows,
    rowCount: query.data?.total ?? 0,
    state: { pagination },
    onPaginationChange: setPagination,
    manualPagination: true,
    manualFiltering: true,
    getRowId: (row) => row.id,
  });

  const hasFilters = Boolean(filters.search || from || to);
  const total = query.data?.total ?? 0;
  const pageCount = Math.max(1, table.getPageCount());

  // Página fuera de rango (ej. ?p=99 con una sola página): ir a la última existente.
  if (query.data && !query.isPlaceholderData && pagination.pageIndex > 0 && pagination.pageIndex >= query.data.pageCount) {
    setPagination((p) => ({ ...p, pageIndex: query.data.pageCount - 1 }));
  }

  // Al cambiar un filtro, regresa a la primera página.
  const firstPage = () => setPagination((p) => (p.pageIndex === 0 ? p : { ...p, pageIndex: 0 }));

  const clear = () => {
    setSearch("");
    setFrom("");
    setTo("");
    firstPage();
  };

  return (
    <section aria-labelledby="historial-title">
      <h2 id="historial-title" className="sr-only">
        Historial de recetas
      </h2>

      <div className="grid gap-x-6 gap-y-4 border-b border-brand-border pb-5 md:grid-cols-[minmax(0,1fr)_auto]" role="search">
        <div>
          <label htmlFor="buscar" className="field-label">
            Buscar por nombre o teléfono
          </label>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-0.5 -translate-y-1/2 text-brand-muted" size={18} />
            <input
              id="buscar"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                firstPage();
              }}
              placeholder="Ej. García o 618 811"
              className="line-input pl-7"
              autoComplete="off"
              maxLength={80}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="desde" className="field-label">
              Desde
            </label>
            <input id="desde" type="date" value={from} max={to || undefined} onChange={(e) => {
                setFrom(e.target.value);
                firstPage();
              }} className="line-input w-40" />
          </div>
          <div>
            <label htmlFor="hasta" className="field-label">
              Hasta
            </label>
            <input
              id="hasta"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                firstPage();
              }}
              className="line-input w-40"
              aria-invalid={invalidRange}
            />
          </div>
          {hasFilters ? (
            <button type="button" className="btn btn-ghost btn-sm mb-0.5" onClick={clear}>
              Limpiar filtros
            </button>
          ) : null}
        </div>
        {invalidRange ? <p className="field-error md:col-span-2">La fecha “Desde” debe ser anterior a “Hasta”.</p> : null}
      </div>

      <div className="mt-2 flex min-h-9 items-center justify-between gap-3 text-sm text-brand-muted" aria-live="polite">
        <span>
          {query.isPending
            ? "Buscando…"
            : query.isError
              ? ""
              : total === 1
                ? "1 receta"
                : `${total.toLocaleString("es-MX")} recetas`}
          {query.isFetching && !query.isPending ? <span className="ml-2 text-brand-primary">Actualizando…</span> : null}
        </span>
      </div>

      {query.isError ? (
        <div role="alert" className="panel mt-2 flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="font-semibold text-brand-danger">{query.error.message}</p>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void query.refetch()}>
            Reintentar
          </button>
        </div>
      ) : (
        <div className={`overflow-x-auto transition-opacity ${query.isPlaceholderData ? "opacity-60" : ""}`}>
          <table className="w-full border-collapse text-left text-[0.9375rem]">
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id} className="border-b-[3px] border-double border-brand-primary">
                  {group.headers.map((header) => (
                    <th
                      key={header.id}
                      scope="col"
                      className={`px-3 py-2.5 text-[0.8125rem] font-semibold text-brand-primary first:pl-1 ${header.column.columnDef.meta?.className ?? ""}`}
                    >
                      {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {query.isPending ? (
                Array.from({ length: 6 }, (_, i) => (
                  <tr key={i} className="border-b border-brand-border">
                    <td className="py-3.5 pr-3 pl-1">
                      <div className="skeleton h-4 w-20" />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="skeleton h-4 w-48 max-w-full" />
                    </td>
                    <td className="hidden px-3 py-3.5 md:table-cell">
                      <div className="skeleton h-4 w-28" />
                    </td>
                    <td className="hidden px-3 py-3.5 lg:table-cell">
                      <div className="skeleton h-4 w-8" />
                    </td>
                    <td className="hidden px-3 py-3.5 lg:table-cell">
                      <div className="skeleton h-4 w-32" />
                    </td>
                    <td className="hidden px-3 py-3.5 xl:table-cell">
                      <div className="skeleton h-4 w-24" />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="ml-auto skeleton h-8 w-40" />
                    </td>
                  </tr>
                ))
              ) : table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-1 py-14 text-center">
                    {hasFilters ? (
                      <>
                        <p className="font-semibold">Ninguna receta coincide con la búsqueda.</p>
                        <p className="mt-1 text-sm text-brand-muted">Revisa la ortografía o amplía el rango de fechas.</p>
                        <button type="button" className="btn btn-outline btn-sm mt-4" onClick={clear}>
                          Limpiar filtros
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="font-semibold">Aún no hay recetas.</p>
                        <p className="mt-1 text-sm text-brand-muted">Captura el primer examen de la vista para verlo aquí.</p>
                        <Link href="/recetas/nueva" className="btn btn-primary mt-4">
                          <PlusIcon size={17} />
                          Nueva receta
                        </Link>
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="border-b border-brand-border transition-colors hover:bg-brand-tint">
                    {row.getAllCells().map((cell) => (
                      <td key={cell.id} className={`px-3 py-2.5 align-middle first:pl-1 ${cell.column.columnDef.meta?.className ?? ""}`}>
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {total > 0 ? (
        <nav aria-label="Paginación" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2">
            <label htmlFor="por-pagina" className="text-brand-muted">
              Por página
            </label>
            <select
              id="por-pagina"
              value={pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="line-input w-auto min-h-8 py-0.5 pr-1 text-sm"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
              Anterior
            </button>
            <span className="min-w-28 text-center tabular-nums text-brand-muted">
              Página {pagination.pageIndex + 1} de {pageCount}
            </span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
              Siguiente
            </button>
          </div>
        </nav>
      ) : null}
    </section>
  );
}
