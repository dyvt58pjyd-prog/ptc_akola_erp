"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction, isCommandAuthority, type CurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { formatDateTime, parseDateTimeIST } from "@/lib/format";
import { gatePassState, nextGatePassNumber } from "@/lib/gatepass";

const MAX_HOURS = 24 * 7;

function refuse(user: CurrentUser): string | null {
  // The capability alone is not enough: the request is explicit that the gate
  // pass is issued by the Principal or the Vice Principal.
  return isCommandAuthority(user) ? null : "Only the Principal or Vice Principal can issue or revoke a gate pass.";
}

export async function issueGatePass(formData: FormData) {
  const { user, error } = await guardAction("outpass.issue");
  if (error || !user) return { error: error ?? "Not permitted." };
  const denial = refuse(user);
  if (denial) return { error: denial };

  const traineeId = field(formData, "traineeId");
  const purpose = field(formData, "purpose").trim();
  const destination = field(formData, "destination").trim();
  const remarks = field(formData, "remarks").trim();
  const fromAt = parseDateTimeIST(field(formData, "fromAt"));
  const toAt = parseDateTimeIST(field(formData, "toAt"));

  if (!traineeId) return { error: "Select the cadet the pass is for." };
  if (purpose.length < 5) return { error: "Give the purpose of the movement (at least 5 characters)." };
  if (destination.length < 2) return { error: "Enter where the cadet is going." };
  if (!fromAt || !toAt) return { error: "Both the departure and return date-times are required." };
  if (toAt <= fromAt) return { error: "The return time must be after the departure time." };
  if (toAt.getTime() - fromAt.getTime() > MAX_HOURS * 3600 * 1000) {
    return { error: "A gate pass cannot run longer than 7 days. Use the leave route for a longer absence." };
  }
  if (toAt.getTime() <= Date.now()) return { error: "The return time is already in the past, so the pass would expire on issue." };

  const trainee = await prisma.trainee.findUnique({
    where: { id: traineeId },
    select: { id: true, fullName: true, chestNo: true, admissionNo: true, status: true, batch: { select: { number: true, code: true } } },
  });
  if (!trainee) return { error: "The selected cadet was not found." };
  if (trainee.status !== "IN_TRAINING") return { error: "A gate pass can only be issued to a cadet in training." };

  const overlap = await prisma.gatePass.findFirst({
    where: {
      traineeId,
      status: "ISSUED",
      toAt: { gt: new Date() },
      fromAt: { lt: toAt },
      AND: [{ toAt: { gt: fromAt } }],
    },
    select: { passNo: true },
  });
  if (overlap) {
    return { error: `An open gate pass (${overlap.passNo}) already covers that period for this cadet.` };
  }

  let created: { id: string; passNo: string } | null = null;
  for (let attempt = 0; attempt < 4 && !created; attempt++) {
    const passNo = await nextGatePassNumber();
    try {
      created = await prisma.gatePass.create({
        data: {
          passNo,
          traineeId,
          purpose,
          destination,
          fromAt,
          toAt,
          remarks: remarks || null,
          issuedById: user.id,
          issuedByName: user.fullName,
        },
        select: { id: true, passNo: true },
      });
    } catch (cause) {
      // A duplicate number can only come from a concurrent issue; pick the next one.
      if ((cause as { code?: string }).code !== "P2002") throw cause;
    }
  }
  if (!created) return { error: "A pass number could not be allocated. Try again." };

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "outpass.issue",
    action: "ISSUE",
    entityType: "GatePass",
    entityId: created.id,
    summary: `Gate pass ${created.passNo} issued to chest ${trainee.chestNo} (${trainee.fullName}) until ${formatDateTime(toAt)}`,
    after: { passNo: created.passNo, fromAt, toAt, destination },
  });

  revalidatePath("/outpasses");
  revalidatePath("/dashboard");
  revalidatePath(`/trainees/${trainee.id}`);
  revalidatePath("/my");
  revalidatePath("/my/outpasses");

  return {
    success: true,
    message: `Gate pass ${created.passNo} issued to chest ${trainee.chestNo}. It expires at ${formatDateTime(toAt)}.`,
  };
}

export async function revokeGatePass(formData: FormData) {
  const { user, error } = await guardAction("outpass.issue");
  if (error || !user) return { error: error ?? "Not permitted." };
  const denial = refuse(user);
  if (denial) return { error: denial };

  const id = field(formData, "id");
  const reason = (field(formData, "reason") || field(formData, "note")).trim();
  if (reason.length < 3) return { error: "Give a short reason for revoking the pass." };

  const pass = await prisma.gatePass.findUnique({
    where: { id },
    select: { id: true, passNo: true, status: true, toAt: true, trainee: { select: { chestNo: true, fullName: true } } },
  });
  if (!pass) return { error: "Gate pass not found." };

  const state = gatePassState(pass);
  if (state === "REVOKED") return { error: "This pass is already revoked." };
  if (state === "EXPIRED") return { error: "This pass has already expired, so there is nothing to revoke." };

  await prisma.gatePass.update({
    where: { id },
    data: {
      status: "REVOKED",
      revokedAt: new Date(),
      revokedByName: user.fullName,
      revokedReason: reason,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "outpass.issue",
    action: "REVOKE",
    entityType: "GatePass",
    entityId: id,
    summary: `Gate pass ${pass.passNo} for chest ${pass.trainee.chestNo} revoked: ${reason}`,
    reason,
    before: { status: pass.status },
    after: { status: "REVOKED", revokedBy: user.fullName },
  });

  revalidatePath("/outpasses");
  revalidatePath(`/outpasses/${id}`);
  revalidatePath("/dashboard");
  revalidatePath("/my");
  revalidatePath("/my/outpasses");

  return { success: true, message: `Gate pass ${pass.passNo} revoked. The record stays in the register.` };
}
