"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { istToday, parseDate } from "@/lib/format";

/* ------------------------------------------------------------------ medical */

export async function addMedicalRecord(formData: FormData) {
  const { user, error } = await guardAction("medical.write");
  if (error || !user) return { error: error ?? "Not permitted." };

  const traineeId = field(formData, "traineeId");
  const examinedAt = parseDate(field(formData, "examinedAt")) ?? istToday();
  const category = field(formData, "category").toUpperCase();
  const fitness = field(formData, "fitness").toUpperCase();
  const notes = field(formData, "notes");

  if (!traineeId) return { error: "Select a trainee." };
  if (!["EXAMINATION", "INCIDENT", "REFERRAL", "FITNESS"].includes(category)) {
    return { error: "Invalid examination category." };
  }
  if (!["FIT", "UNFIT", "UNDER_TREATMENT"].includes(fitness)) return { error: "Invalid fitness outcome." };
  if (notes.length < 5) return { error: "Record clinical notes (at least 5 characters)." };

  const trainee = await prisma.trainee.findUnique({
    where: { id: traineeId },
    select: { fullName: true, admissionNo: true },
  });
  if (!trainee) return { error: "Trainee not found." };

  const record = await prisma.medicalRecord.create({
    data: { traineeId, examinedAt, category, fitness, notes, officerName: user.fullName },
  });

  // The note itself is never copied into the audit summary: the audit records that
  // the restricted record was created and by whom.
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "medical.write",
    action: "CREATE",
    entityType: "MedicalRecord",
    entityId: record.id,
    summary: `Medical ${category.toLowerCase()} recorded for ${trainee.fullName} (${trainee.admissionNo}) — ${fitness}`,
    after: { traineeId, category, fitness },
  });

  revalidatePath("/medical");
  revalidatePath("/fitness");
  return { success: true, message: `Medical record saved (${fitness}).` };
}

/* ------------------------------------------------------------------ fitness */

export async function addFitnessRecord(formData: FormData) {
  const { user, error } = await guardAction("fitness.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const traineeId = field(formData, "traineeId");
  const recordedAt = parseDate(field(formData, "recordedAt")) ?? istToday();
  const heightCm = Number(field(formData, "heightCm")) || null;
  const weightKg = Number(field(formData, "weightKg")) || null;
  const runSeconds = Number(field(formData, "runSeconds")) || null;
  const pushUps = Number(field(formData, "pushUps")) || null;
  const sitUps = Number(field(formData, "sitUps")) || null;
  const verdict = field(formData, "verdict").toUpperCase() === "FAIL" ? "FAIL" : "PASS";
  const notes = field(formData, "notes") || null;

  if (!traineeId) return { error: "Select a trainee." };
  if (heightCm !== null && (heightCm < 120 || heightCm > 220)) return { error: "Height must be between 120 and 220 cm." };
  if (weightKg !== null && (weightKg < 35 || weightKg > 140)) return { error: "Weight must be between 35 and 140 kg." };
  if (runSeconds !== null && (runSeconds < 300 || runSeconds > 2400)) {
    return { error: "1600 m timing must be between 5 and 40 minutes (300–2400 seconds)." };
  }

  const trainee = await prisma.trainee.findUnique({
    where: { id: traineeId },
    select: { fullName: true, admissionNo: true },
  });
  if (!trainee) return { error: "Trainee not found." };

  const record = await prisma.fitnessRecord.create({
    data: {
      traineeId,
      recordedAt,
      heightCm,
      weightKg,
      runSeconds,
      pushUps,
      sitUps,
      verdict,
      notes,
      recordedByName: user.fullName,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "fitness.manage",
    action: "CREATE",
    entityType: "FitnessRecord",
    entityId: record.id,
    summary: `Fitness assessment for ${trainee.fullName} (${trainee.admissionNo}) — ${verdict}`,
    after: { traineeId, runSeconds, pushUps, sitUps, verdict },
  });

  revalidatePath("/fitness");
  return { success: true, message: `Fitness record saved (${verdict}).` };
}

/* --------------------------------------------------------------- discipline */

export async function openCase(formData: FormData) {
  const { user, error } = await guardAction("discipline.write");
  if (error || !user) return { error: error ?? "Not permitted." };

  const traineeId = field(formData, "traineeId") || null;
  const staffId = field(formData, "staffId") || null;
  const category = field(formData, "category").toUpperCase() || "CONDUCT";
  const description = field(formData, "description");

  if (!traineeId && !staffId) return { error: "Select the trainee or staff member concerned." };
  if (description.length < 10) return { error: "Describe the incident (at least 10 characters)." };

  const year = new Date().getFullYear();
  const count = await prisma.disciplinaryCase.count({ where: { caseNo: { startsWith: `PTC/DISC/${year}/` } } });
  const caseNo = `PTC/DISC/${year}/${String(count + 1).padStart(3, "0")}`;

  const subject = traineeId
    ? await prisma.trainee.findUnique({ where: { id: traineeId }, select: { fullName: true } })
    : await prisma.staff.findUnique({ where: { id: staffId! }, select: { fullName: true } });

  const disciplinaryCase = await prisma.disciplinaryCase.create({
    data: { caseNo, traineeId, staffId, category, description, openedByName: user.fullName },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "discipline.write",
    action: "OPEN_CASE",
    entityType: "DisciplinaryCase",
    entityId: disciplinaryCase.id,
    summary: `Opened case ${caseNo} (${category}) against ${subject?.fullName ?? "unknown"}`,
    after: { caseNo, category, traineeId, staffId },
  });

  revalidatePath("/discipline");
  return { success: true, message: `Case ${caseNo} opened.` };
}

export async function closeCase(formData: FormData) {
  const { user, error } = await guardAction("discipline.write");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const status = field(formData, "status").toUpperCase();
  const outcome = field(formData, "note");

  if (!["OPEN", "ENQUIRY", "CLOSED"].includes(status)) return { error: "Invalid case status." };
  if (status === "CLOSED" && outcome.trim().length < 5) {
    return { error: "Record the finding or action taken before closing the case." };
  }

  const existing = await prisma.disciplinaryCase.findUnique({ where: { id } });
  if (!existing) return { error: "Case not found." };

  await prisma.disciplinaryCase.update({
    where: { id },
    data: {
      status,
      outcome: status === "CLOSED" ? outcome : existing.outcome,
      closedAt: status === "CLOSED" ? new Date() : null,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "discipline.write",
    action: status === "CLOSED" ? "CLOSE_CASE" : "UPDATE_CASE",
    entityType: "DisciplinaryCase",
    entityId: id,
    summary: `${existing.caseNo}: ${existing.status} → ${status}`,
    reason: outcome || null,
    before: { status: existing.status },
    after: { status },
  });

  revalidatePath("/discipline");
  return { success: true };
}
