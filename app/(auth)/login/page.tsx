import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <Suspense fallback={<div className="skeleton h-[26rem] w-full max-w-[34rem]" />}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
