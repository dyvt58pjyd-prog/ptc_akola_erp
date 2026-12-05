"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction, SCOPES } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";

function refresh() {
  revalidatePath("/access");
  revalidatePath("/dashboard");
}

/**
 * The vendor's seat is not an institution appointment. It is provisioned with the
 * installation and is deliberately outside everything the Access section manages.
 */
async function isVendorAccount(userId: string): Promise<boolean> {
  const assignment = await prisma.userRole.findFirst({
    where: { userId, role: { code: "DEVELOPER" } },
    select: { id: true },
  });
  return Boolean(assignment);
}

export async function createUser(formData: FormData) {
  const { user, error } = await guardAction("access.user.create");
  if (error || !user) return { error: error ?? "Not permitted." };

  const username = field(formData, "username").toLowerCase();
  const fullName = field(formData, "fullName");
  const email = field(formData, "email") || null;
  const password = field(formData, "password");
  const roleCode = field(formData, "roleCode");
  const scope = field(formData, "scope") || "DEPARTMENT";
  const departmentId = field(formData, "departmentId") || null;
  const forceChange = field(formData, "forceChange") !== "false";

  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return { error: "Username must be 3–32 characters: letters, numbers, dot, dash or underscore." };
  }
  if (fullName.length < 3) return { error: "Full name is required." };
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { error: "Password must be at least 10 characters and include a letter and a number." };
  }
  if (!SCOPES.includes(scope as (typeof SCOPES)[number])) return { error: "Invalid scope." };

  const role = await prisma.role.findUnique({ where: { code: roleCode } });
  if (!role) return { error: "Select a valid role." };
  if (role.code === "DEVELOPER") {
    return { error: "The Developer seat is provisioned by the vendor and cannot be created here." };
  }
  if (role.code === "TRAINEE") {
    return { error: "Cadet sign-ins are created by the enrolment form, not from Access control." };
  }

  if (await prisma.user.findUnique({ where: { username } })) {
    return { error: "That username is already taken." };
  }

  const created = await prisma.user.create({
    data: {
      username,
      fullName,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      mustChangePassword: forceChange,
      roles: {
        create: { roleId: role.id, scope, departmentId: scope === "DEPARTMENT" ? departmentId : null },
      },
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "access.user.create",
    action: "CREATE",
    entityType: "User",
    entityId: created.id,
    summary: `Created account ${username} with role ${role.name} (${scope})`,
    after: { username, fullName, roleCode, scope, departmentId },
  });

  refresh();
  return { success: true, message: `Account ${username} created.` };
}

export async function setUserActive(formData: FormData) {
  const { user, error } = await guardAction("access.user.update");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const active = field(formData, "active") === "true";

  if (!id) return { error: "Missing account." };
  if (id === user.id) return { error: "You cannot deactivate your own account." };

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { error: "Account not found." };
  if (await isVendorAccount(id)) return { error: "The developer account is managed by the vendor." };

  await prisma.user.update({ where: { id }, data: { isActive: active } });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "access.user.update",
    action: active ? "ACTIVATE" : "DEACTIVATE",
    entityType: "User",
    entityId: id,
    summary: `${active ? "Activated" : "Deactivated"} account ${target.username}`,
  });

  refresh();
  return { success: true };
}

/** Release an account locked by repeated failed sign-ins. */
export async function unlockUser(formData: FormData) {
  const { user, error } = await guardAction("access.user.update");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { error: "Account not found." };
  if (!target.lockedUntil && target.failedLoginCount === 0) return { error: "This account is not locked." };

  await prisma.user.update({
    where: { id },
    data: { failedLoginCount: 0, lockedUntil: null },
  });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "access.user.update",
    action: "UNLOCK",
    entityType: "User",
    entityId: id,
    summary: `Unlocked account ${target.username} (${target.failedLoginCount} failed attempt(s) cleared)`,
  });

  refresh();
  return { success: true, message: `Account ${target.username} unlocked.` };
}

export async function resetPassword(formData: FormData) {
  const { user, error } = await guardAction("access.user.update");
  if (error || !user) return { error: error ?? "Not permitted." };

  const userId = field(formData, "userId");
  const password = field(formData, "password");
  const forceChange = field(formData, "forceChange") !== "false";
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { error: "Password must be at least 10 characters and include a letter and a number." };
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) return { error: "Account not found." };
  if (await isVendorAccount(userId)) return { error: "The developer account is managed by the vendor." };

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await bcrypt.hash(password, 10), mustChangePassword: forceChange },
  });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "access.user.update",
    action: "RESET_PASSWORD",
    entityType: "User",
    entityId: userId,
    summary: `Reset password for ${target.username}`,
  });

  refresh();
  return { success: true, message: "Password reset. Share the new password securely." };
}

export async function grantRole(formData: FormData) {
  const { user, error } = await guardAction("access.user.update");
  if (error || !user) return { error: error ?? "Not permitted." };

  const userId = field(formData, "userId");
  const roleCode = field(formData, "roleCode");
  const scope = field(formData, "scope") || "DEPARTMENT";
  const departmentId = field(formData, "departmentId") || null;

  const [target, role] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.role.findUnique({ where: { code: roleCode } }),
  ]);
  if (!target) return { error: "Account not found." };
  if (!role) return { error: "Role not found." };
  if (!SCOPES.includes(scope as (typeof SCOPES)[number])) return { error: "Invalid scope." };
  if (role.code === "DEVELOPER") {
    return { error: "The Developer seat is provisioned by the vendor and cannot be granted here." };
  }
  if (role.code === "TRAINEE") {
    return { error: "Cadet sign-ins are created by the enrolment form, not from Access control." };
  }
  if (await isVendorAccount(userId)) {
    return { error: "The developer account holds the vendor seat only; institution roles cannot be added to it." };
  }

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId, roleId: role.id } },
    update: { scope, departmentId: scope === "DEPARTMENT" ? departmentId : null },
    create: { userId, roleId: role.id, scope, departmentId: scope === "DEPARTMENT" ? departmentId : null },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "access.user.update",
    action: "GRANT_ROLE",
    entityType: "User",
    entityId: userId,
    summary: `Granted ${role.name} to ${target.username} at ${scope} scope`,
    after: { roleCode, scope, departmentId },
  });

  refresh();
  return { success: true, message: "Role granted." };
}

export async function revokeRole(formData: FormData) {
  const { user, error } = await guardAction("access.user.update");
  if (error || !user) return { error: error ?? "Not permitted." };

  const assignmentId = field(formData, "assignmentId");
  const assignment = await prisma.userRole.findUnique({
    where: { id: assignmentId },
    include: { role: true, user: true },
  });
  if (!assignment) return { error: "Role assignment not found." };

  if (assignment.userId === user.id && assignment.role.code === "SUPER_ADMIN") {
    return { error: "You cannot remove your own Super Administrator grant." };
  }
  if (assignment.role.code === "DEVELOPER") {
    return { error: "The Developer seat is provisioned by the vendor and cannot be revoked here." };
  }
  if (assignment.role.code === "TRAINEE") {
    return { error: "A cadet's sign-in follows the cadet record and is managed from there." };
  }
  if (assignment.role.code === "SUPER_ADMIN") {
    const count = await prisma.userRole.count({ where: { role: { code: "SUPER_ADMIN" } } });
    if (count <= 1) return { error: "At least one Super Administrator must remain." };
  }

  await prisma.userRole.delete({ where: { id: assignmentId } });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "access.user.update",
    action: "REVOKE_ROLE",
    entityType: "User",
    entityId: assignment.userId,
    summary: `Revoked ${assignment.role.name} from ${assignment.user.username}`,
    before: { roleCode: assignment.role.code, scope: assignment.scope },
  });

  refresh();
  return { success: true };
}

export async function togglePermission(formData: FormData) {
  const { user, error } = await guardAction("access.role.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const roleId = field(formData, "roleId");
  const permissionKey = field(formData, "permissionKey");

  const [role, permission] = await Promise.all([
    prisma.role.findUnique({ where: { id: roleId } }),
    prisma.permission.findUnique({ where: { key: permissionKey } }),
  ]);
  if (!role || !permission) return { error: "Role or capability not found." };
  if (role.code === "SUPER_ADMIN") {
    return { error: "The Super Administrator always holds every capability and cannot be edited." };
  }
  if (role.code === "DEVELOPER") {
    return { error: "The Developer role is provisioned by the vendor and cannot be edited." };
  }

  const existing = await prisma.rolePermission.findUnique({
    where: { roleId_permissionId: { roleId, permissionId: permission.id } },
  });

  if (existing) {
    await prisma.rolePermission.delete({
      where: { roleId_permissionId: { roleId, permissionId: permission.id } },
    });
  } else {
    await prisma.rolePermission.create({ data: { roleId, permissionId: permission.id } });
  }

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "access.role.manage",
    action: existing ? "REVOKE_PERMISSION" : "GRANT_PERMISSION",
    entityType: "Role",
    entityId: roleId,
    summary: `${existing ? "Revoked" : "Granted"} ${permission.key} on ${role.name}`,
  });

  refresh();
  return { success: true };
}
