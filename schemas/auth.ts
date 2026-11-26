import { z } from "zod";

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Escribe tu usuario").max(80).toLowerCase(),
  password: z.string().min(1, "Escribe tu contraseña").max(200),
});

export type LoginInput = z.input<typeof loginSchema>;
