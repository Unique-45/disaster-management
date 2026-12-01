// Express side. Adjust field names to match your schema.prisma.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient(); // reuse your existing client if you have one
const AI_URL = process.env.AI_URL ?? "http://localhost:8001";

async function callAi(path: string, body: unknown) {
  try {
    const res = await fetch(`${AI_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null; // AI unavailable: no recommendation
  }
}

// Call this AFTER the report is saved. Do not make the SOS response wait for it.
export async function validateReport(reportId: string) {
  try {
    const r = await prisma.incidentReport.findUnique({ where: { id: reportId } });
    if (!r) return;
    const recent = await prisma.incidentReport.findMany({
      where: {
        id: { not: r.id },
        createdAt: { gte: new Date(r.createdAt.getTime() - 30 * 60 * 1000), lte: r.createdAt },
      },
      take: 50,
    });
    const toDto = (x: typeof r) => ({
      id: x.id,
      category: x.incidentType,
      description: x.description,
      latitude: x.latitude,
      longitude: x.longitude,
      createdAt: x.createdAt,
    });
    const result = await callAi("/validate", { report: toDto(r), recent: recent.map(toDto) });
    if (!result) return;
    await prisma.inferenceRecord.create({
      data: { incidentId: r.id, module: "REPORT_VALIDATION", output: result },
    });
  } catch (err) {
    console.error("AI validation skipped", (err as Error).message);
  }
}

// For the demo, pass team capacity and specialization from a small config or seed data.
export const matchTeams = (input: unknown) => callAi("/match", input);
