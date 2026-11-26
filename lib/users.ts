import type { UserDTO } from "@/schemas/usuario";

export function toUserDTO(u: { _id: unknown; name: string; username: string; role: string; active: boolean; createdAt?: Date }): UserDTO {
  return {
    id: String(u._id),
    name: u.name,
    username: u.username,
    role: u.role as UserDTO["role"],
    active: u.active,
    createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : "",
  };
}
