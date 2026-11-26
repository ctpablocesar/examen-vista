/** Datos fijos que siembra el runner E2E (iguales en cada corrida y en cualquier óptica nueva). */

export const PORT = 3201;
export const BASE_URL = `http://localhost:${PORT}`;
export const SESSION_SECRET = "e2e-secret-de-pruebas-con-mas-de-32-caracteres";

export const USERS = {
  admin: { name: "Admin Pruebas", username: "admin.e2e", password: "AdminE2e2026", role: "admin" },
  operador: { name: "Laura Operadora", username: "laura.e2e", password: "Operadora2026", role: "operador" },
  inactivo: { name: "Usuario Inactivo", username: "inactivo.e2e", password: "Inactivo2026", role: "operador", active: false },
} as const;

/** Receta de referencia con id, fechas y datos fijos (para capturas y PDF deterministas). */
export const RECETA_ID = "665000000000000000000001";
export const RECETA_LARGA_ID = "665000000000000000000002";
export const FIXED_NOW = "2026-01-15T10:00:00-06:00";

export const RECETA = {
  fecha: "2026-01-15",
  nombre: "Juan Pérez Rodríguez",
  tel: "618 811 62 25",
  avSC: { od: "20/40", oi: "20/60" },
  rxAnterior: { od: "-1.00 -0.50 x 180", oi: "-1.25 x 175" },
  rx: {
    od: { esf: "-1.25", cyl: "-0.50", eje: "180", add: "+2.00" },
    oi: { esf: "-1.50", cyl: "-0.75", eje: "170", add: "+2.00" },
  },
  di: "64",
  alturaBif: "18",
  micas: "BIF FT PHOTOGREY",
  avCC: { od: "20/20", oi: "20/25" },
  queratometrias: { od: { valor: "43.25", ac: "44.00" }, oi: { valor: "43.50", ac: "44.25" } },
  observaciones: "Revisión anual. Se recomienda antirreflejante.",
  hipertenso: "Sí, controlado",
  diabetico: "No",
  otros: "Cirugía de cataratas OD en 2019.",
  edad: "58",
  ocupacion: "Profesor",
  reviso: "Admin Pruebas",
};

/** Receta con textos al máximo permitido: comprueba que la hoja no desborda. */
export const RECETA_LARGA = {
  ...RECETA,
  nombre: "María Guadalupe de los Ángeles Fernández-Castañeda y Villaseñor de la Peña Hernández Ruiz Ochoa".slice(0, 120),
  rxAnterior: { od: "-10.75 -4.50 x 180 ADD +3.00 prisma 2 BI".padEnd(60, "x"), oi: "-11.00".padEnd(60, "y") },
  otros: "Antecedentes ".repeat(18).slice(0, 240),
  observaciones: "Observación extensa del paciente. ".repeat(18).slice(0, 600),
  ocupacion: "Ingeniera en sistemas computacionales y administración pública".slice(0, 80),
};

export const EXTRA_RECETAS = 27;
