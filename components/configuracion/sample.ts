import { emptyReceta } from "@/schemas/receta";

/** Receta de ejemplo para la vista previa de la hoja en /configuracion. */
export function sampleReceta(micas: string) {
  return emptyReceta({
    // Fecha fija: la vista previa se prerenderiza en el servidor y no debe cambiar con el día.
    fecha: "2026-01-15",
    nombre: "María Fernanda López Rivas",
    tel: "618 123 45 67",
    avSC: { od: "20/40", oi: "20/50" },
    rxAnterior: { od: "-1.00 -0.50 x 180", oi: "-1.25 x 170" },
    rx: {
      od: { esf: "-1.25", cyl: "-0.50", eje: "180", add: "+1.50" },
      oi: { esf: "-1.50", cyl: "-0.75", eje: "175", add: "+1.50" },
    },
    di: "62",
    alturaBif: "18",
    micas,
    avCC: { od: "20/20", oi: "20/20" },
    queratometrias: { od: { valor: "43.25", ac: "44.00" }, oi: { valor: "43.50", ac: "44.25" } },
    hipertenso: "No",
    diabetico: "No",
    otros: "Uso prolongado de pantallas.",
    edad: "47",
    ocupacion: "Contadora",
    reviso: "Lic. Opt.",
    observaciones: "Control en 12 meses.",
  });
}
