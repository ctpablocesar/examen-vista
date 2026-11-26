import type { Page } from "@playwright/test";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";

export type PdfPage = { widthMm: number; heightMm: number; text: string; colors: Set<string> };

const PT_TO_MM = 25.4 / 72;

/** Colores usados en los operadores de dibujo (relleno y trazo) de una página. */
function colorsOf(ops: { fnArray: number[]; argsArray: unknown[][] }) {
  const out = new Set<string>();
  const rgbOps = new Set([OPS.setFillRGBColor, OPS.setStrokeRGBColor]);
  ops.fnArray.forEach((fn, i) => {
    if (!rgbOps.has(fn)) return;
    const args = ops.argsArray[i] as unknown[];
    // pdfjs entrega el color como "#rrggbb" o como [r, g, b] (0–255).
    const value = typeof args[0] === "string" ? args[0] : `#${(args as number[]).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
    out.add(value.toUpperCase());
  });
  return out;
}

export async function readPdf(buffer: Buffer): Promise<PdfPage[]> {
  const task = getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  const pages: PdfPage[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const [x0, y0, x1, y1] = page.view;
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ");
    pages.push({ widthMm: (x1 - x0) * PT_TO_MM, heightMm: (y1 - y0) * PT_TO_MM, text, colors: colorsOf(await page.getOperatorList()) });
  }
  await task.destroy();
  return pages;
}

/** Hace que window.print no abra el diálogo real y cuente las llamadas. */
export async function stubPrint(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __printCalls: number };
    w.__printCalls = 0;
    window.print = () => {
      w.__printCalls += 1;
    };
  });
}

/** Abre la hoja de impresión y espera a que datos, fuentes y logo estén listos. */
export async function openPrint(page: Page, id: string, query = "auto=0") {
  await stubPrint(page);
  await page.goto(`/recetas/${id}/imprimir?${query}`);
  await page.locator('[data-print-ready="true"]').waitFor();
}

/** PDF como lo imprime Chrome: tamaño de @page, fondos y colores incluidos. */
export async function printToPdf(page: Page) {
  await page.emulateMedia({ media: "print" });
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  await page.emulateMedia({ media: "screen" });
  return readPdf(pdf);
}

export const isGray = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return Math.abs(r - g) <= 2 && Math.abs(g - b) <= 2;
};
