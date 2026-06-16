import { NextResponse } from "next/server";
import { setSession, validSupervisor } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const username = String(body?.username || "").trim();
  const password = String(body?.password || "");

  if (!validSupervisor(username, password)) {
    return NextResponse.json({ error: "Usuario o clave incorrecta." }, { status: 401 });
  }

  await setSession(username);
  return NextResponse.json({ ok: true });
}
