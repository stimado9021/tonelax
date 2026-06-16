import { NextResponse } from "next/server";
import { isLoggedIn } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cleanText, parseDateOnly, parsePositiveNumber, uniqueCleanList } from "@/lib/validation";

export async function GET() {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  try {
    const campaigns = await prisma.campaign.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        workers: { orderBy: { createdAt: "asc" } },
        days: {
          orderBy: { date: "asc" },
          include: { assignments: { orderBy: { workerName: "asc" } } },
        },
      },
    });

    return NextResponse.json({ campaigns });
  } catch {
    return NextResponse.json({ error: "No se pudieron cargar las campanas." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const name = cleanText(body?.name);
  const product = cleanText(body?.product);
  const startDate = parseDateOnly(body?.startDate);
  const price = parsePositiveNumber(body?.price);
  const workers = uniqueCleanList(body?.workers);

  if (!name || !product || !startDate || !price || !workers.length) {
    return NextResponse.json({ error: "Faltan datos validos de la campana." }, { status: 400 });
  }

  try {
    const campaign = await prisma.campaign.create({
      data: {
        name,
        startDate,
        product,
        price,
        workers: {
          create: workers.map((workerName) => ({ name: workerName })),
        },
      },
      include: { workers: true, days: { include: { assignments: true } } },
    });

    return NextResponse.json({ campaign }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "No se pudo crear la campana." }, { status: 500 });
  }
}
