import { z } from "zod";
import { requiredText } from "./common";

export const password = z
  .string()
  .min(8, "Mínimo 8 caracteres")
  .max(72, "Máximo 72 caracteres")
  // bcrypt sólo usa los primeros 72 bytes: más largo daría contraseñas equivalentes.
  .refine((v) => new TextEncoder().encode(v).length <= 72, "Máximo 72 bytes (los acentos cuentan doble)")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Incluye letras y números");

export const role = z.enum(["admin", "operador"], { message: "Elige un rol" });

export const usernameField = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Mínimo 3 caracteres")
  .max(80, "Máximo 80 caracteres")
  .regex(/^[a-z0-9._@-]+$/, "Usa letras, números, punto, guion o @");

export const createUserSchema = z.object({
  name: requiredText(80, "Escribe el nombre"),
  username: usernameField,
  password,
  role,
});

export const updateUserSchema = z
  .object({
    name: requiredText(80, "Escribe el nombre").optional(),
    role: role.optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nada que actualizar");

export const resetPasswordSchema = z.object({ password });

export type CreateUserInput = z.input<typeof createUserSchema>;

export type UserDTO = {
  id: string;
  name: string;
  username: string;
  role: "admin" | "operador";
  active: boolean;
  createdAt: string;
};
