import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * Liveness and readiness for whoever operates the installation: the database
 * answers, the schema is present, and the licence state is reported. No secrets
 * and no counts that would identify an individual.
 */
export async function GET() {
  const startedAt = Date.now();
  let database = "down";
  let schema = "missing";
  let licence = "unknown";
  let accounts = 0;

  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "up";
    const [users, license] = await Promise.all([
      prisma.user.count(),
      prisma.license.findUnique({ where: { id: "current" }, select: { expiresAt: true, key: true } }),
    ]);
    accounts = users;
    schema = "ok";
    if (!license?.key) licence = "evaluation";
    else if (license.expiresAt && license.expiresAt.getTime() < Date.now()) licence = "expired";
    else licence = "active";
  } catch {
    database = "down";
  }

  // Deliberately public: an uptime check needs no session. It reveals health,
  // never records.
  const body = {
    status: database === "up" && schema === "ok" ? "ok" : "degraded",
    database,
    schema,
    licence,
    accounts,
    latencyMs: Date.now() - startedAt,
    checkedAt: new Date().toISOString(),
  };

  return Response.json(body, {
    status: body.status === "ok" ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}

export const runtime = "nodejs";
