import { prisma } from "@/lib/prisma";
import { isDeveloper } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * A portable snapshot of the installation's operational data, for off-site
 * safekeeping before an upgrade or a migration.
 *
 * Deliberately excluded: password hashes, two-factor secrets, reset codes and
 * the binary contents of photographs and attachments. A backup of records must
 * never double as a credential dump — restore those separately from the
 * database provider's own backup.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || !isDeveloper(user)) {
    return Response.json({ error: "Developer console only." }, { status: 403 });
  }

  const [
    license,
    settings,
    issuedLicenses,
    users,
    roles,
    permissions,
    rolePermissions,
    userRoles,
    departments,
    trainees,
    staff,
    staffInvites,
    staffRegistrations,
    batches,
    squads,
    batchTrainers,
    courses,
    subjects,
    attendance,
    leaveApplications,
    gatePasses,
    hostelBlocks,
    hostelRooms,
    beds,
    allocations,
    items,
    stockEntries,
    assessments,
    marks,
    medicalRecords,
    disciplinaryCases,
    fitnessRecords,
    registerEntries,
    budgetHeads,
    expenses,
    vehicles,
    fuelLogs,
    messMenus,
    announcements,
    smsMessages,
    enrollments,
    loginAttempts,
  ] = await Promise.all([
    prisma.license.findMany(),
    prisma.setting.findMany(),
    prisma.issuedLicense.findMany(),
    prisma.user.findMany({
      select: {
        id: true,
        username: true,
        fullName: true,
        email: true,
        isActive: true,
        lastLoginAt: true,
        lastLoginIp: true,
        mustChangePassword: true,
        failedLoginCount: true,
        lockedUntil: true,
        totpEnabledAt: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.role.findMany(),
    prisma.permission.findMany(),
    prisma.rolePermission.findMany(),
    prisma.userRole.findMany(),
    prisma.department.findMany(),
    prisma.trainee.findMany(),
    prisma.staff.findMany(),
    prisma.staffInvite.findMany(),
    prisma.staffRegistration.findMany(),
    prisma.batch.findMany(),
    prisma.squad.findMany(),
    prisma.batchTrainer.findMany(),
    prisma.course.findMany(),
    prisma.subject.findMany(),
    prisma.attendanceRecord.findMany(),
    prisma.leaveApplication.findMany(),
    prisma.gatePass.findMany(),
    prisma.hostelBlock.findMany(),
    prisma.hostelRoom.findMany(),
    prisma.bed.findMany(),
    prisma.hostelAllocation.findMany(),
    prisma.item.findMany(),
    prisma.stockEntry.findMany(),
    prisma.assessment.findMany(),
    prisma.mark.findMany(),
    prisma.medicalRecord.findMany(),
    prisma.disciplinaryCase.findMany(),
    prisma.fitnessRecord.findMany(),
    prisma.registerEntry.findMany(),
    prisma.budgetHead.findMany(),
    prisma.expense.findMany(),
    prisma.vehicle.findMany(),
    prisma.fuelLog.findMany(),
    prisma.messMenu.findMany(),
    prisma.announcement.findMany(),
    prisma.smsMessage.findMany(),
    prisma.enrollment.findMany(),
    prisma.loginAttempt.findMany({ orderBy: { createdAt: "desc" }, take: 5000 }),
  ]);

  const payload = {
    format: "ptc-akola-erp-backup",
    version: 1,
    generatedAt: new Date().toISOString(),
    generatedBy: user.username,
    note: "Credentials and binary files are excluded by design. Record counts: " + users.length + " accounts.",
    tables: {
      license,
      settings,
      issuedLicenses,
      users,
      roles,
      permissions,
      rolePermissions,
      userRoles,
      departments,
      trainees,
      staff,
      staffInvites,
      staffRegistrations,
      batches,
      squads,
      batchTrainers,
      courses,
      subjects,
      attendance,
      leaveApplications,
      gatePasses,
      hostelBlocks,
      hostelRooms,
      beds,
      allocations,
      items,
      stockEntries,
      assessments,
      marks,
      medicalRecords,
      disciplinaryCases,
      fitnessRecords,
      registerEntries,
      budgetHeads,
      expenses,
      vehicles,
      fuelLogs,
      messMenus,
      announcements,
      smsMessages,
      enrollments,
      loginAttempts,
    },
  };

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "developer.console",
    action: "BACKUP",
    entityType: "Installation",
    summary: `${user.fullName} downloaded a data backup of the installation`,
  });

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="ptc-akola-erp-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
