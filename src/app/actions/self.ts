"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction, getCurrentUser, can } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { eachDay, parseDate } from "@/lib/format";
import { ensureTraineeLogin, resetTraineePassword } from "@/lib/trainee-login";

// A gate outpass is no longer a leave type: the Principal or Vice Principal issue
// it separately from the outpass register.
const TYPES = ["CASUAL", "MEDICAL", "SPECIAL"];

/* ---------------------------------------------------------------- self-service */

/** A trainee applies in their own name; the trainee id comes from the session. */
export async function applyOwnLeave(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has expired. Sign in again." };
  if (!can(user, "self.leave.apply")) return { error: "This account cannot apply for leave." };

  const trainee = await prisma.trainee.findUnique({
    where: { userId: user.id },
    select: { id: true, fullName: true, chestNo: true, admissionNo: true },
  });
  if (!trainee) return { error: "No trainee record is linked to this account." };

  const leaveType = field(formData, "leaveType").toUpperCase();
  const fromDate = parseDate(field(formData, "fromDate"));
  const toDate = parseDate(field(formData, "toDate"));
  const reason = field(formData, "reason");

  if (!TYPES.includes(leaveType)) return { error: "Select a valid leave type." };
  if (!fromDate || !toDate) return { error: "Both dates are required." };
  if (toDate < fromDate) return { error: "The end date cannot be before the start date." };
  if (reason.length < 5) return { error: "Give a brief reason (at least 5 characters)." };

  const days = eachDay(fromDate, toDate).length;
  if (days > 30) return { error: "A single application cannot exceed 30 days. Speak to the office for a longer absence." };

  const overlap = await prisma.leaveApplication.findFirst({
    where: {
      traineeId: trainee.id,
      status: { in: ["PENDING", "APPROVED"] },
      fromDate: { lte: toDate },
      toDate: { gte: fromDate },
    },
  });
  if (overlap) return { error: "An overlapping leave application already exists." };

  const application = await prisma.leaveApplication.create({
    data: {
      applicantType: "TRAINEE",
      leaveType,
      fromDate,
      toDate,
      days,
      reason,
      traineeId: trainee.id,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "self.leave.apply",
    action: "CREATE",
    entityType: "LeaveApplication",
    entityId: application.id,
    summary: `Chest ${trainee.chestNo} applied for ${leaveType} leave: ${days} day(s)`,
    after: { leaveType, fromDate, toDate, days },
  });

  revalidatePath("/my");
  revalidatePath("/my/leave");
  revalidatePath("/leave");
  revalidatePath("/dashboard");
  return { success: true, message: `${days}-day ${leaveType.toLowerCase()} application submitted for approval.` };
}

/* ------------------------------------------------------------ office provisioning */

export async function provisionTraineeLogin(formData: FormData) {
  const { user, error } = await guardAction("trainee.update");
  if (error || !user) return { error: error ?? "Not permitted." };

  const traineeId = field(formData, "id");
  const trainee = await prisma.trainee.findUnique({
    where: { id: traineeId },
    select: { id: true, fullName: true, chestNo: true, admissionNo: true },
  });
  if (!trainee) return { error: "Trainee not found." };

  const login = await ensureTraineeLogin(trainee.id);
  if (!login) return { error: "The login could not be created." };

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "trainee.update",
    action: login.created ? "CREATE" : "CONFIRM",
    entityType: "User",
    entityId: login.username,
    summary: `Trainee login ${login.created ? "created" : "confirmed"} for chest ${trainee.chestNo} (${login.username})`,
  });

  revalidatePath(`/trainees/${trainee.id}`);
  revalidatePath("/access");
  return {
    success: true,
    message: login.created
      ? `Login created. Username ${login.username} · first password ${login.password}. Hand it over in person and ask the recruit to keep it private.`
      : `Login already active. Username ${login.username}.`,
  };
}

export async function resetTraineeLogin(formData: FormData) {
  const { user, error } = await guardAction("trainee.update");
  if (error || !user) return { error: error ?? "Not permitted." };

  const traineeId = field(formData, "id");
  const trainee = await prisma.trainee.findUnique({
    where: { id: traineeId },
    select: { id: true, fullName: true, chestNo: true },
  });
  if (!trainee) return { error: "Trainee not found." };

  const login = await resetTraineePassword(trainee.id);
  if (!login) return { error: "The login could not be reset." };

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "trainee.update",
    action: "RESET_PASSWORD",
    entityType: "User",
    entityId: login.username,
    summary: `Trainee login password reset for chest ${trainee.chestNo} (${login.username})`,
  });

  revalidatePath(`/trainees/${trainee.id}`);
  return { success: true, message: `Password reset to ${login.password} for ${login.username}.` };
}
