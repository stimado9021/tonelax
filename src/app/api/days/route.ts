import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { isLoggedIn } from "@/lib/auth";
import { calculateAssignments } from "@/lib/calculations";
import { prisma } from "@/lib/prisma";
import { parseDateOnly, parsePositiveNumber } from "@/lib/validation";

export async function POST(request: Request) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const campaignId = String(body?.campaignId || "");
  const workDate = parseDateOnly(body?.date);
  const tons = parsePositiveNumber(body?.tons);
  const workerIds = Array.isArray(body?.workerIds) ? [...new Set(body.workerIds.map(String))] : [];

  if (!campaignId || !workDate || !tons || !workerIds.length) {
    return NextResponse.json({ error: "Faltan fecha, toneladas validas o asistencia." }, { status: 400 });
  }

  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    include: { workers: true },
  });

  if (!campaign) {
    return NextResponse.json({ error: "Campana no encontrada." }, { status: 404 });
  }

  if (campaign.status === "closed") {
    return NextResponse.json(
      { error: "No se pueden registrar jornadas en una campana cerrada." },
      { status: 409 },
    );
  }

  const presentWorkers = campaign.workers.filter((worker: { id: string }) => workerIds.includes(worker.id));
  if (!presentWorkers.length) {
    return NextResponse.json({ error: "Selecciona trabajadores asistentes." }, { status: 400 });
  }

  const calc = calculateAssignments(tons, campaign.price, presentWorkers);

  try {
    const day = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const existing = await tx.workDay.findUnique({
        where: { campaignId_date: { campaignId, date: workDate } },
      });

      if (existing) {
        await tx.assignment.deleteMany({ where: { dayId: existing.id } });
        return tx.workDay.update({
          where: { id: existing.id },
          data: {
            tons,
            price: campaign.price,
            total: calc.total,
            assignments: { create: calc.assignments },
          },
          include: { assignments: { orderBy: { workerName: "asc" } } },
        });
      }

      return tx.workDay.create({
        data: {
          campaignId,
          date: workDate,
          tons,
          price: campaign.price,
          total: calc.total,
          assignments: { create: calc.assignments },
        },
        include: { assignments: { orderBy: { workerName: "asc" } } },
      });
    });

    return NextResponse.json({ day });
  } catch {
    return NextResponse.json({ error: "No se pudo guardar la jornada." }, { status: 500 });
  }
}
