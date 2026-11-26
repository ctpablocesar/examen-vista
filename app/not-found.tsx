import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "No encontrado", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-xl flex-col items-start justify-center gap-3 px-6 py-16">
      <h1 className="text-2xl font-bold text-brand-primary">No encontramos esta página</h1>
      <p className="text-brand-muted">La receta o la dirección no existe, o fue eliminada.</p>
      <Link href="/recetas" className="btn btn-primary mt-2">
        Ir al historial
      </Link>
    </main>
  );
}
