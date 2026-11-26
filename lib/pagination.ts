/** Página de la URL saneada: entero entre 1 y 10 000 (la API rechaza otros valores). */
export function pageFromParam(value: string | null) {
  const n = Number(value ?? 1);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
}
