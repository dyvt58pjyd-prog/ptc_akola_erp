import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { readSession } from "./session";
import catalogue from "./catalogue.json";

export type Permission = { key: string; module: string; action: string; label: string };
export type RoleTemplate = {
  code: string;
  name: string;
  description: string;
  scope: string;
  permissions: string[];
};

export const PERMISSIONS = catalogue.permissions as Permission[];
export const ROLES = catalogue.roles as RoleTemplate[];
export const DEPARTMENTS = catalogue.departments;
export const SCOPES = ["GLOBAL", "INSTITUTION", "DEPARTMENT", "BATCH", "SELF"] as const;

export type CurrentUser = {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
  lastLoginIp: string | null;
  roles: { code: string; name: string; scope: string; departmentId: string | null }[];
  permissions: Set<string>;
  isSuperAdmin: boolean;
};

type AuthRow = {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
  lastLoginIp: string | null;
  roleCode: string | null;
  roleName: string | null;
  roleScope: string | null;
  departmentId: string | null;
  permissionKey: string | null;
};

/**
 * A page needs the same account on every navigation. The joined query is one
 * round-trip, but caching it for a few seconds removes that cost from rapid
 * clicks while a revoked account loses access almost immediately.
 */
const userCache = new Map<string, { at: number; user: CurrentUser }>();
const USER_TTL_MS = 5_000;

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await readSession();
  if (!session) return null;

  const cached = userCache.get(session.userId);
  if (cached && Date.now() - cached.at < USER_TTL_MS) return cached.user;

  // One round-trip. A nested role/permission include makes Prisma issue several
  // sequential queries, which is seconds of latency on a remote database and is
  // paid by every single page.
  const rows = await prisma.$queryRaw<AuthRow[]>`
    SELECT u.id, u.username, u."fullName", u.email, u."isActive", u."mustChangePassword",
           u."lastLoginAt", u."lastLoginIp",
           r.code AS "roleCode", r.name AS "roleName", ur.scope AS "roleScope", ur."departmentId",
           p.key AS "permissionKey"
    FROM "User" u
    LEFT JOIN "UserRole" ur ON ur."userId" = u.id
    LEFT JOIN "Role" r ON r.id = ur."roleId"
    LEFT JOIN "RolePermission" rp ON rp."roleId" = r.id
    LEFT JOIN "Permission" p ON p.id = rp."permissionId"
    WHERE u.id = ${session.userId}
  `;

  if (rows.length === 0 || !rows[0].isActive) return null;
  const first = rows[0];
  const permissions = new Set<string>();
  const roles = new Map<string, { code: string; name: string; scope: string; departmentId: string | null }>();
  for (const row of rows) {
    if (row.roleCode) {
      roles.set(row.roleCode, {
        code: row.roleCode,
        name: row.roleName ?? row.roleCode,
        scope: row.roleScope ?? "SELF",
        departmentId: row.departmentId,
      });
    }
    if (row.permissionKey) permissions.add(row.permissionKey);
  }

  const roleList = [...roles.values()];
  const isSuperAdmin = roleList.some((role) => role.code === "SUPER_ADMIN");
  if (isSuperAdmin) for (const permission of PERMISSIONS) permissions.add(permission.key);

  const currentUser: CurrentUser = {
    id: first.id,
    username: first.username,
    fullName: first.fullName,
    email: first.email,
    isActive: first.isActive,
    mustChangePassword: first.mustChangePassword,
    lastLoginAt: first.lastLoginAt,
    lastLoginIp: first.lastLoginIp,
    roles: roleList,
    permissions,
    isSuperAdmin,
  };
  userCache.set(currentUser.id, { at: Date.now(), user: currentUser });
  return currentUser;
}

/** Accounts provisioned for a trainee hold this role and nothing else. */
export function isTraineeAccount(user: CurrentUser | null): boolean {
  return Boolean(user?.roles.some((role) => role.code === "TRAINEE"));
}

/**
 * Guard for the trainee self-service portal. Staff accounts are sent back to the
 * administration dashboard; a trainee account without a linked record is refused.
 */
export async function requireTrainee(): Promise<{ user: CurrentUser; trainee: TraineeSelf }> {
  const user = await requireUser();
  if (!isTraineeAccount(user)) redirect("/dashboard");

  const trainee = await prisma.trainee.findUnique({
    where: { userId: user.id },
    select: {
      id: true,
      admissionNo: true,
      chestNo: true,
      fullName: true,
      dateOfBirth: true,
      gender: true,
      bloodGroup: true,
      mobile: true,
      district: true,
      unit: true,
      education: true,
      joiningDate: true,
      status: true,
      photoUrl: true,
      batchId: true,
      batch: { select: { code: true, number: true, name: true } },
      squad: { select: { name: true } },
    },
  });

  // The sign-in is created when the enrolment form is submitted, before the
  // office admits the applicant. Until then the account sees its application
  // status rather than the self-service registers.
  if (!trainee) redirect("/status");
  return { user, trainee };
}

export type TraineeSelf = {
  id: string;
  admissionNo: string;
  chestNo: string;
  fullName: string;
  dateOfBirth: Date | null;
  gender: string | null;
  bloodGroup: string | null;
  mobile: string | null;
  district: string | null;
  unit: string | null;
  education: string | null;
  joiningDate: Date;
  status: string;
  photoUrl: string | null;
  batchId: string | null;
  batch: { code: string; number: string | null; name: string } | null;
  squad: { name: string } | null;
};

export function can(user: CurrentUser | null, permission: string): boolean {
  return Boolean(user && (user.isSuperAdmin || user.permissions.has(permission)));
}

export function canAny(user: CurrentUser | null, permissions: string[]): boolean {
  return permissions.some((permission) => can(user, permission));
}

/**
 * The Administrative Officer is the establishment head: admissions, staff,
 * batches and dak. The vendor's developer seat is NOT part of the police
 * establishment and holds none of these powers.
 */
export function isAdministrativeOfficer(user: CurrentUser | null): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  return user.roles.some((role) => role.code === "ADMIN_OFFICER");
}

/**
 * The vendor's own seat, and nothing else. It is the only account allowed into
 * the developer console (licence issuing and application settings), and it is
 * deliberately outside the police chain of command: no approvals, no gate
 * passes, no institution registers. The console has its own layout, so it stays
 * reachable even when a licence has expired and the administration portal closed.
 */
export function isDeveloper(user: CurrentUser | null): boolean {
  if (!user) return false;
  return user.roles.some((role) => role.code === "DEVELOPER");
}

/**
 * The Principal (the Superintendent of Police at the centre) and the Vice
 * Principal are the command authority: cadet leave is sanctioned by them, and
 * only they may issue or revoke a gate pass. The developer is never included.
 */
export function isCommandAuthority(user: CurrentUser | null): boolean {
  if (!user) return false;
  if (user.isSuperAdmin) return true;
  return user.roles.some((role) => role.code === "PRINCIPAL" || role.code === "VICE_PRINCIPAL");
}

/** Page guard: sends visitors to the sign-in screen. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Page guard for one capability. */
export async function requirePermission(permission: string): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user, permission)) redirect(`/dashboard?denied=${encodeURIComponent(permission)}`);
  return user;
}

/** Server-action guard. */
export async function guardAction(
  permission: string
): Promise<{ user: CurrentUser | null; error: string | null }> {
  const user = await getCurrentUser();
  if (!user) return { user: null, error: "Your session has expired. Sign in again." };
  if (!can(user, permission)) return { user: null, error: "You do not have permission for this action." };
  return { user, error: null };
}

/**
 * Batch visibility. `null` means "all batches"; an array limits the caller to those
 * batches (instructors), and an empty array means no batch at all.
 */
export async function visibleBatchIds(user: CurrentUser): Promise<string[] | null> {
  const wide = user.roles.some((role) => role.scope === "GLOBAL" || role.scope === "INSTITUTION");
  if (wide || user.isSuperAdmin) return null;

  const assignments = await prisma.batchTrainer.findMany({
    where: { userId: user.id },
    select: { batchId: true },
  });
  return assignments.map((assignment) => assignment.batchId);
}

/** Department visibility, same convention as visibleBatchIds. */
export function visibleDepartmentIds(user: CurrentUser): string[] | null {
  const wide = user.roles.some((role) => role.scope === "GLOBAL" || role.scope === "INSTITUTION");
  if (wide || user.isSuperAdmin) return null;
  return user.roles.map((role) => role.departmentId).filter((id): id is string => Boolean(id));
}
