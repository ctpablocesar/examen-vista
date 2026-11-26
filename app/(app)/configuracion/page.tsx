import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfigForm } from "@/components/configuracion/ConfigForm";
import { requirePageUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Configuración" };

/** Verifica el permiso contra la base de datos (el proxy sólo conoce el rol del JWT). */
async function Guarded() {
  await requirePageUser("settings:manage");
  return <ConfigForm />;
}

export default function ConfiguracionPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 sm:px-6">
      <Suspense fallback={<div className="skeleton mt-8 h-[40rem] w-full" />}>
        <Guarded />
      </Suspense>
    </div>
  );
}
