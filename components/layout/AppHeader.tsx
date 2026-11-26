"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BrandMark } from "@/components/BrandMark";
import { useBrand } from "@/components/Providers";
import { LogoutIcon, MenuIcon, PlusIcon } from "@/components/ui/icons";
import type { SessionUser } from "@/lib/auth/session";
import { can, ROLE_LABELS } from "@/lib/permissions";

type NavItem = { href: string; label: string; match: (p: string) => boolean };

export function AppHeader({ user }: { user: SessionUser }) {
  const brand = useBrand();
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const items: NavItem[] = [
    { href: "/recetas", label: "Historial", match: (p) => p === "/recetas" || (/^\/recetas\/[^/]+$/.test(p) && p !== "/recetas/nueva") },
  ];
  if (can(user.role, "usuarios:manage")) items.push({ href: "/usuarios", label: "Usuarios", match: (p) => p.startsWith("/usuarios") });
  if (can(user.role, "settings:manage")) items.push({ href: "/configuracion", label: "Configuración", match: (p) => p.startsWith("/configuracion") });

  async function logout() {
    setLeaving(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    queryClient.clear();
    router.replace("/login");
    router.refresh();
  }

  const isNew = pathname === "/recetas/nueva";

  return (
    <header className="sticky top-0 z-30 bg-brand-surface/95 backdrop-blur supports-[backdrop-filter]:bg-brand-surface/85 print:hidden">
      <div className="double-rule">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <Link href="/recetas" className="flex h-11 min-w-0 shrink items-center rounded-sm" aria-label={`${brand.name}: ir al historial`}>
            <BrandMark brand={brand} size={1.9} unit="rem" showTagline={false} imgClassName="max-h-11 max-w-44" />
          </Link>

          <nav aria-label="Principal" className="ml-4 hidden items-stretch gap-1 self-stretch md:flex">
            {items.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex items-center px-3 text-[0.9375rem] font-medium transition-colors ${
                    active ? "text-brand-primary" : "text-brand-muted hover:text-brand-primary"
                  }`}
                >
                  {item.label}
                  {active ? <span className="absolute inset-x-3 bottom-0 h-[3px] bg-brand-primary" aria-hidden /> : null}
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {!isNew ? (
              <Link href="/recetas/nueva" className="btn btn-primary hidden sm:inline-flex">
                <PlusIcon size={17} />
                Nueva receta
              </Link>
            ) : null}

            <div className="hidden items-center gap-3 border-l border-brand-border pl-3 md:flex">
              <div className="text-right leading-tight">
                <p className="max-w-40 truncate text-sm font-semibold">{user.name}</p>
                <p className="text-xs text-brand-muted">{ROLE_LABELS[user.role]}</p>
              </div>
              <button type="button" onClick={logout} disabled={leaving} className="btn btn-ghost btn-sm" title="Cerrar sesión">
                <LogoutIcon size={17} />
                <span className="sr-only lg:not-sr-only">Salir</span>
              </button>
            </div>

            <button
              type="button"
              className="btn btn-ghost btn-sm md:hidden"
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((v) => !v)}
            >
              <MenuIcon />
              <span className="sr-only">Menú</span>
            </button>
          </div>
        </div>
      </div>

      {open ? (
        <nav id="mobile-nav" aria-label="Principal" className="border-b border-brand-border bg-brand-surface md:hidden">
          <ul className="mx-auto flex max-w-7xl flex-col px-4 py-2">
            {[{ href: "/recetas/nueva", label: "Nueva receta", match: () => isNew }, ...items].map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={item.match(pathname) ? "page" : undefined}
                  className="block py-2.5 font-medium text-brand-text aria-[current=page]:text-brand-primary"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="mt-1 flex items-center justify-between border-t border-brand-border pt-3 pb-1">
              <span className="text-sm">
                {user.name} <span className="text-brand-muted">({ROLE_LABELS[user.role]})</span>
              </span>
              <button type="button" onClick={logout} disabled={leaving} className="btn btn-outline btn-sm">
                <LogoutIcon size={16} /> Salir
              </button>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}

export function AppHeaderFallback() {
  return (
    <header className="sticky top-0 z-30 bg-brand-surface print:hidden">
      <div className="double-rule">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6">
          <div className="skeleton h-8 w-40" />
          <div className="ml-auto skeleton h-9 w-32" />
        </div>
      </div>
    </header>
  );
}
