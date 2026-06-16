export function calculateAssignments(
  tons: number,
  price: number | string | { toString(): string },
  workers: Array<{ id: string; name: string }>,
) {
  const total = Number(tons) * Number(price);
  const amount = workers.length ? total / workers.length : 0;
  return {
    total,
    amount,
    assignments: workers.map((worker) => ({
      workerId: worker.id,
      workerName: worker.name,
      amount,
    })),
  };
}
