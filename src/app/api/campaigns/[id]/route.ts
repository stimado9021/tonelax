import { NextResponse } from "next/server";
import { isLoggedIn } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const status = body?.status === "closed" ? "closed" : "active";

  try {
    const campaign = await prisma.campaign.update({ where: { id }, data: { status } });
    return NextResponse.json({ campaign });
  } catch {
    return NextResponse.json({ error: "Campana no encontrada." }, { status: 404 });
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const { id } = await params;

  try {
    await prisma.campaign.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Campana no encontrada." }, { status: 404 });
  }
}
