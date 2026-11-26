import { NextResponse, type NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { authorize, jsonError } from "@/lib/auth/session";
import { connectDB } from "@/lib/db";
import { fieldErrors, readJson } from "@/lib/http";
import { User } from "@/models/User";
import { createUserSchema } from "@/schemas/usuario";
import { toUserDTO } from "@/lib/users";

const noStore = { "Cache-Control": "private, no-store" };

export async function GET() {
  const auth = await authorize("usuarios:manage");
  if (!auth.ok) return auth.response;
  await connectDB();
  const users = await User.find().sort({ active: -1, name: 1 }).lean();
  return NextResponse.json({ items: users.map(toUserDTO) }, { headers: noStore });
}

export async function POST(request: NextRequest) {
  const auth = await authorize("usuarios:manage");
  if (!auth.ok) return auth.response;

  const parsed = createUserSchema.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "Revisa los campos marcados", { fieldErrors: fieldErrors(parsed.error) });

  await connectDB();
  const { password, ...data } = parsed.data;
  if (await User.exists({ username: data.username })) {
    return jsonError(409, "Ese usuario ya existe", { fieldErrors: { username: "Ese usuario ya existe. Elige otro." } });
  }
  const user = await User.create({ ...data, passwordHash: await bcrypt.hash(password, 12), active: true });
  return NextResponse.json(toUserDTO(user.toObject()), { status: 201, headers: noStore });
}
