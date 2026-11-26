export type Role = "admin" | "operador";

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrador",
  operador: "Operador",
};

const PERMISSIONS = {
  "receta:create": ["admin", "operador"],
  "receta:read": ["admin", "operador"],
  "receta:print": ["admin", "operador"],
  "receta:update": ["admin"],
  "receta:delete": ["admin"],
  "usuarios:manage": ["admin"],
  "settings:manage": ["admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | undefined | null, permission: Permission) {
  if (!role) return false;
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

/** Rutas de página restringidas por permiso (usado por proxy.ts). */
export const PAGE_PERMISSIONS: { prefix: string; permission: Permission }[] = [
  { prefix: "/usuarios", permission: "usuarios:manage" },
  { prefix: "/configuracion", permission: "settings:manage" },
];
