/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * First-run bootstrap for a real installation.
 *
 * Creates only what the application needs to start: the permission catalogue,
 * system roles, departments and the vendor's developer account. It deliberately
 * does not create demo staff, trainees, passwords, attendance or registers.
 *
 *   node prisma/bootstrap.js
 *
 * Idempotent: safe to run on every start.
 */
const { prisma, seedCatalogue, seedDeveloper } = require("./seed.js");

async function main() {
  await seedCatalogue();
  await seedDeveloper();

  const existing = await prisma.auditLog.findFirst({
    where: { action: "INSTALLATION_INITIALISED" },
    select: { id: true },
  });
  if (!existing) {
    await prisma.auditLog.create({
      data: {
        actorName: "system",
        capability: "settings.manage",
        action: "INSTALLATION_INITIALISED",
        entityType: "System",
        summary: "Installation initialised: catalogue, roles, departments and the developer account",
      },
    });
  }

  console.log("Installation ready (catalogue + developer account; no demo data).");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
