"use server";

import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { guardAction, isAdministrativeOfficer, type CurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { parseDate } from "@/lib/format";
import { storePhoto } from "@/lib/upload";
import {
  PUBLIC_FORM_BOT_MESSAGE,
  isHoneypotTripped,
  publicFormAllowed,
  recordPublicSubmission,
} from "@/lib/public-form";
import { requestContext } from "@/lib/login-security";
import { DESIGNATION_OPTIONS } from "@/lib/staff-hierarchy";
import {
  STAFF_ROLE_OPTIONS,
  nextEmployeeCode,
  nextStaffReference,
  roleForDesignation,
} from "@/lib/staff-roles";

function officerDenied(user: CurrentUser): string | null {
  return isAdministrativeOfficer(user)
    ? null
    : "Only the Administrative Officer can issue staff registration links or approve staff accounts.";
}

/* ------------------------------------------------------------------ invites */

export async function createStaffInvite(formData: FormData) {
  const { user, error } = await guardAction("staff.create");
  if (error || !user) return { error: error ?? "Not permitted." };
  const denial = officerDenied(user);
  if (denial) return { error: denial };

  const designation = field(formData, "designation").trim();
  const departmentId = field(formData, "departmentId").trim();
  const note = field(formData, "note").trim();
  const days = Math.min(60, Math.max(1, Number(field(formData, "days")) || 7));

  if (designation && !DESIGNATION_OPTIONS.includes(designation)) {
    return { error: "Select a designation from the list, or leave it open for the applicant." };
  }
  if (departmentId) {
    const department = await prisma.department.findUnique({ where: { id: departmentId }, select: { id: true } });
    if (!department) return { error: "The selected department was not found." };
  }

  const token = randomBytes(9).toString("base64url");
  const invite = await prisma.staffInvite.create({
    data: {
      token,
      designation: designation || null,
      departmentId: departmentId || null,
      note: note || null,
      createdById: user.id,
      createdByName: user.fullName,
      expiresAt: new Date(Date.now() + days * 86_400_000),
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "staff.create",
    action: "CREATE",
    entityType: "StaffInvite",
    entityId: invite.id,
    summary: `Staff registration link issued${designation ? ` for ${designation}` : ""}, valid ${days} day(s)`,
  });

  revalidatePath("/staff/registrations");
  return {
    success: true,
    message: `Registration link created. It expires in ${days} day(s); copy it from the list below and give it to the staff member.`,
  };
}

/* --------------------------------------------------------- public submission */

export async function submitStaffRegistration(formData: FormData) {
  // Public form, same defences as the enrolment form.
  const { ip, userAgent } = await requestContext();
  if (isHoneypotTripped(formData)) return { error: PUBLIC_FORM_BOT_MESSAGE };
  if (!(await publicFormAllowed("STAFF_REG", ip))) return { error: PUBLIC_FORM_BOT_MESSAGE };
  const token = field(formData, "token");
  const invite = await prisma.staffInvite.findUnique({ where: { token } });
  if (!invite) return { error: "This registration link is not valid. Ask the office for a new link." };
  if (invite.usedAt) return { error: "This registration link has already been used. Ask the office for a new link." };
  if (invite.expiresAt.getTime() < Date.now()) {
    return { error: "This registration link has expired. Ask the office for a new link." };
  }

  const fullName = field(formData, "fullName").trim().replace(/\s+/g, " ");
  const mobileRaw = field(formData, "mobile").replace(/\D/g, "");
  const mobile = mobileRaw.length === 12 && mobileRaw.startsWith("91") ? mobileRaw.slice(2) : mobileRaw.slice(-10);
  const password = field(formData, "password");
  const confirm = field(formData, "confirmPassword");
  const email = field(formData, "email").trim();
  const designation = (invite.designation ?? field(formData, "designation")).trim();
  const departmentId = (invite.departmentId ?? field(formData, "departmentId")).trim();
  const joiningDate = parseDate(field(formData, "joiningDate"));

  if (fullName.length < 3) return { error: "Enter your full name as it appears in the service record." };
  if (!/^[6-9]\d{9}$/.test(mobile)) return { error: "Enter a valid 10-digit Indian mobile number — it becomes your username." };
  if (password.length < 8) return { error: "Choose a password of at least 8 characters." };
  if (password !== confirm) return { error: "The two passwords do not match." };
  if (!designation || !DESIGNATION_OPTIONS.includes(designation)) {
    return { error: "Select your designation from the list." };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address, or leave it blank." };

  const [existingUser, existingRegistration] = await Promise.all([
    prisma.user.findUnique({ where: { username: mobile }, select: { id: true } }),
    prisma.staffRegistration.findUnique({ where: { mobile }, select: { id: true } }),
  ]);
  if (existingUser || existingRegistration) {
    return { error: "An account or application already exists for this mobile number. Sign in, or contact the office." };
  }

  let photoUrl: string;
  try {
    const stored = await storePhoto(formData.get("photo"), "staff");
    if (!stored) return { error: "A passport-style photograph is required." };
    photoUrl = stored;
  } catch (photoError) {
    return { error: photoError instanceof Error ? photoError.message : "The photograph could not be stored." };
  }

  const reference = await nextStaffReference();
  const user = await prisma.user.create({
    data: {
      username: mobile,
      passwordHash: await bcrypt.hash(password, 10),
      fullName,
      email: email || null,
      // The account cannot sign in until the administrative officer approves it.
      isActive: false,
    },
    select: { id: true },
  });

  try {
    await prisma.staffRegistration.create({
      data: {
        reference,
        inviteId: invite.id,
        userId: user.id,
        fullName,
        mobile,
        email: email || null,
        designation,
        departmentId: departmentId || null,
        joiningDate,
        photoUrl,
      },
    });
    await prisma.staffInvite.update({ where: { id: invite.id }, data: { usedAt: new Date() } });
  } catch (cause) {
    await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    console.error("Staff registration could not be saved", cause);
    return { error: "The registration could not be saved. Try again or contact the office." };
  }

  await audit({
    actorId: user.id,
    actorName: fullName,
    capability: "staff.register",
    action: "CREATE",
    entityType: "StaffRegistration",
    entityId: reference,
    summary: `Staff self-registration ${reference} submitted for ${designation} (mobile ${mobile})`,
  });

  await recordPublicSubmission("STAFF_REG", ip, userAgent);

  revalidatePath("/staff/registrations");
  redirect(`/staff/register?token=${encodeURIComponent(token)}&done=${encodeURIComponent(reference)}`);
}

/* -------------------------------------------------------------- approval */

export async function approveStaffRegistration(formData: FormData) {
  const { user, error } = await guardAction("staff.create");
  if (error || !user) return { error: error ?? "Not permitted." };
  const denial = officerDenied(user);
  if (denial) return { error: denial };

  const id = field(formData, "id");
  const roleCode = field(formData, "roleCode") || undefined;
  const employeeCodeInput = field(formData, "employeeCode").trim().toUpperCase();
  const note = field(formData, "note").trim();

  const registration = await prisma.staffRegistration.findUnique({ where: { id } });
  if (!registration) return { error: "Staff application not found." };
  if (registration.status !== "PENDING") return { error: "This application has already been decided." };

  const resolvedRole = roleCode || roleForDesignation(registration.designation);
  if (!STAFF_ROLE_OPTIONS.some((role) => role.code === resolvedRole)) {
    return { error: "Select a valid role for the account." };
  }

  const role = await prisma.role.findUnique({ where: { code: resolvedRole } });
  if (!role) return { error: "The selected role is not seeded." };

  const employeeCode = employeeCodeInput || (await nextEmployeeCode());
  if (await prisma.staff.findUnique({ where: { employeeCode }, select: { id: true } })) {
    return { error: `Employee code ${employeeCode} is already in use. Enter another.` };
  }

  try {
    await prisma.$transaction([
      prisma.staff.create({
        data: {
          employeeCode,
          fullName: registration.fullName,
          designation: registration.designation,
          mobile: registration.mobile,
          email: registration.email,
          joiningDate: registration.joiningDate,
          status: "ACTIVE",
          photoUrl: registration.photoUrl,
          userId: registration.userId,
          departmentId: registration.departmentId,
        },
      }),
      prisma.user.update({
        where: { id: registration.userId },
        data: { isActive: true, fullName: registration.fullName },
      }),
      prisma.userRole.create({
        data: {
          userId: registration.userId,
          roleId: role.id,
          scope: role.scope,
          departmentId: registration.departmentId,
        },
      }),
      prisma.staffRegistration.update({
        where: { id },
        data: {
          status: "APPROVED",
          decidedByName: user.fullName,
          decidedAt: new Date(),
          decisionNote: note || null,
          roleCode: resolvedRole,
          employeeCode,
        },
      }),
    ]);
  } catch (cause) {
    console.error("Staff approval failed", cause);
    return { error: "The account could not be created. Check the employee code and try again." };
  }

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "staff.create",
    action: "APPROVE",
    entityType: "StaffRegistration",
    entityId: registration.reference,
    summary: `Staff ${registration.fullName} approved as ${role.name} (${employeeCode}), sign-in ${registration.mobile}`,
    after: { employeeCode, role: resolvedRole },
  });

  revalidatePath("/staff");
  revalidatePath("/staff/registrations");
  revalidatePath("/access");
  return {
    success: true,
    message: `${registration.fullName} approved. Sign-in ${registration.mobile} is active with the ${role.name} role.`,
  };
}

export async function rejectStaffRegistration(formData: FormData) {
  const { user, error } = await guardAction("staff.create");
  if (error || !user) return { error: error ?? "Not permitted." };
  const denial = officerDenied(user);
  if (denial) return { error: denial };

  const id = field(formData, "id");
  const reason = (field(formData, "reason") || field(formData, "note")).trim();
  if (reason.length < 3) return { error: "Give a short reason for rejecting the application." };

  const registration = await prisma.staffRegistration.findUnique({ where: { id } });
  if (!registration) return { error: "Staff application not found." };
  if (registration.status !== "PENDING") return { error: "This application has already been decided." };

  await prisma.staffRegistration.update({
    where: { id },
    data: {
      status: "REJECTED",
      decidedByName: user.fullName,
      decidedAt: new Date(),
      decisionNote: reason,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "staff.create",
    action: "REJECT",
    entityType: "StaffRegistration",
    entityId: registration.reference,
    summary: `Staff registration ${registration.reference} rejected: ${reason}`,
    reason,
  });

  revalidatePath("/staff/registrations");
  return { success: true, message: "Application rejected. The sign-in remains disabled." };
}
