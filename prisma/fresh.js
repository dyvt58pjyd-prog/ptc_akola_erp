/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Fresh installation for PTC Akola ERP.
 *
 * Clears every operational table (cadets, staff, batches, registers, approvals,
 * stores, hostel, vehicles, notices, audit trail, accounts), keeps the licence
 * and the institution settings, re-seeds the role/permission catalogue and
 * provisions exactly one sign-in: the Administrative Officer, who then creates
 * every other account from inside the application.
 *
 *   node prisma/fresh.js
 */
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const catalogue = require("../src/lib/catalogue.json");

const prisma = new PrismaClient();

const ADMIN = {
  username: "admin",
  password: "Admin@PTC",
  fullName: "Administrative Officer",
  email: "admin@ptcakola.gov.in",
};

// Child tables first; TRUNCATE ... CASCADE settles the remaining references.
const OPERATIONAL_TABLES = [
  "Mark",
  "Assessment",
  "MedicalRecord",
  "FitnessRecord",
  "DisciplinaryCase",
  "AttendanceRecord",
  "LeaveApplication",
  "GatePass",
  "SmsMessage",
  "Announcement",
  "MessMenu",
  "FuelLog",
  "Vehicle",
  "Expense",
  "BudgetHead",
  "RegisterEntry",
  "StockEntry",
  "Item",
  "HostelAllocation",
  "Bed",
  "HostelRoom",
  "HostelBlock",
  "Squad",
  "BatchTrainer",
  "Trainee",
  "Enrollment",
  "StaffInvite",
  "StaffRegistration",
  "Staff",
  "Batch",
  "Subject",
  "Course",
  "LoginAttempt",
  "AuditLog",
  "UserRole",
  "User",
];

async function clearOperationalData() {
  const list = OPERATIONAL_TABLES.map((table) => `"${table}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  console.log(`✓ cleared ${OPERATIONAL_TABLES.length} operational tables`);
}

async function seedCatalogue() {
  for (const permission of catalogue.permissions) {
    await prisma.permission.upsert({
      where: { key: permission.key },
      update: { module: permission.module, action: permission.action, label: permission.label },
      create: permission,
    });
  }

  const allPermissions = await prisma.permission.findMany();
  for (const template of catalogue.roles) {
    const role = await prisma.role.upsert({
      where: { code: template.code },
      update: { name: template.name, description: template.description, scope: template.scope },
      create: { ...template, isSystem: true, permissions: undefined },
    });
    const keys = template.permissions.includes("*")
      ? allPermissions.map((permission) => permission.key)
      : template.permissions;
    const wanted = allPermissions.filter((permission) => keys.includes(permission.key));

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    if (wanted.length) {
      await prisma.rolePermission.createMany({
        data: wanted.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
      });
    }
  }

  for (const department of catalogue.departments) {
    await prisma.department.upsert({
      where: { code: department.code },
      update: { name: department.name, nameMr: department.nameMr },
      create: department,
    });
  }

  console.log(
    `✓ catalogue: ${catalogue.permissions.length} permissions, ${catalogue.roles.length} roles, ${catalogue.departments.length} departments`
  );
}

async function seedAdministrativeOfficer() {
  const role = await prisma.role.findUnique({ where: { code: "ADMIN_OFFICER" } });
  if (!role) throw new Error("ADMIN_OFFICER role is missing from the catalogue.");
  const department = await prisma.department.findUnique({ where: { code: "ADMIN" } });

  const user = await prisma.user.create({
    data: {
      username: ADMIN.username,
      passwordHash: await bcrypt.hash(ADMIN.password, 10),
      fullName: ADMIN.fullName,
      email: ADMIN.email,
      isActive: true,
      mustChangePassword: true,
      roles: {
        create: { roleId: role.id, scope: "INSTITUTION", departmentId: department?.id ?? null },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      actorId: user.id,
      actorName: user.fullName,
      action: "INSTALL",
      entityType: "Installation",
      summary: "Fresh installation: operational data cleared and the Administrative Officer account provisioned.",
    },
  });

  console.log(`✓ account: ${ADMIN.username} (Administrative Officer) — change the password after the first sign-in`);
}

async function main() {
  await clearOperationalData();
  await seedCatalogue();
  await seedAdministrativeOfficer();
  console.log("\nDone. Sign in as admin and create the rest of the establishment from Access control.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
