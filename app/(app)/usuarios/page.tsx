import type { Metadata } from "next";
import { Suspense } from "react";
import { UsuariosManager } from "@/components/usuarios/UsuariosManager";
import { requirePageUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Usuarios" };

/** Verifica el permiso contra la base de datos (el proxy sólo conoce el rol del JWT). */
async function Guarded() {
  await requirePageUser("usuarios:manage");
  return <UsuariosManager />;
}

export default function UsuariosPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
      <Suspense fallback={<div className="skeleton mt-8 h-64 w-full" />}>
        <Guarded />
      </Suspense>
    </div>
  );
}
