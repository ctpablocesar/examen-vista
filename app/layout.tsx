import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/Providers";
import { ThemeProvider } from "@/components/ThemeProvider";
import { getBrand } from "@/lib/brand";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBrand();
  const icon = brand.hasUploadedLogo && brand.logoUrl ? brand.logoUrl : `/api/brand/icon?v=${brand.updatedAt ?? "0"}`;
  return {
    title: { default: brand.name, template: `%s | ${brand.name}` },
    description: `Exámenes de la vista de ${brand.name}`,
    applicationName: brand.name,
    icons: { icon },
    robots: { index: false, follow: false },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const brand = await getBrand();
  return { themeColor: brand.colors.primary };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const brand = await getBrand();
  return (
    <html lang="es" className={`${fontVariables} h-full antialiased`} data-print-mode={brand.printMode}>
      <head>
        <ThemeProvider brand={brand} />
      </head>
      <body className="min-h-full bg-brand-bg text-brand-text">
        <Providers brand={brand}>{children}</Providers>
      </body>
    </html>
  );
}
