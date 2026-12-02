"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction, visibleBatchIds } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { istToday, parseDate } from "@/lib/format";

const STATUSES = ["PRESENT", "ABSENT", "LEAVE", "OD", "LATE"];

export async function markAttendance(formData: FormData) {
  const { user, error } = await guardAction("attendance.mark");
  if (error || !user) return { error: error ?? "Not permitted." };

  const batchId = field(formData, "batchId");
  const date = parseDate(field(formData, "date"));
  const session = field(formData, "session");

  if (!batchId) return { error: "Select a batch." };
  if (!date) return { error: "Select a valid date." };
  if (!["MORNING", "AFTERNOON"].includes(session)) return { error: "Select a session." };

  const scope = await visibleBatchIds(user);
  if (scope !== null && !scope.includes(batchId)) {
    return { error: "You are not assigned to this batch." };
  }

  const today = istToday();
  if (date.getTime() !== today.getTime() && !user.permissions.has("attendance.correct")) {
    return { error: "Past or future dates need the attendance-correction capability." };
  }
  if (date > today) return { error: "Attendance cannot be marked for a future date." };

  const trainees = await prisma.trainee.findMany({
    where: { batchId, status: "IN_TRAINING" },
    select: { id: true },
  });
  if (trainees.length === 0) return { error: "This batch has no trainees in training." };

  const allowed = new Set(trainees.map((trainee) => trainee.id));
  const entries: { traineeId: string; status: string }[] = [];

  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("s:")) continue;
    const traineeId = key.slice(2);
    const status = String(value);
    if (!allowed.has(traineeId) || !STATUSES.includes(status)) continue;
    entries.push({ traineeId, status });
  }

  if (entries.length === 0) return { error: "No attendance was submitted." };

  await prisma.$transaction(
    entries.map((entry) =>
      prisma.attendanceRecord.upsert({
        where: {
          traineeId_date_session: { traineeId: entry.traineeId, date, session },
        },
        update: { status: entry.status, markedBy: user.id },
        create: {
          traineeId: entry.traineeId,
          date,
          session,
          status: entry.status,
          markedBy: user.id,
        },
      })
    )
  );

  const batch = await prisma.batch.findUnique({ where: { id: batchId }, select: { code: true } });
  const present = entries.filter((entry) => entry.status === "PRESENT" || entry.status === "OD").length;

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "attendance.mark",
    action: "MARK_ATTENDANCE",
    entityType: "Attendance",
    entityId: `${batchId}:${date.toISOString().slice(0, 10)}:${session}`,
    summary: `${batch?.code ?? "Batch"} ${session.toLowerCase()} ${date.toISOString().slice(0, 10)}: ${present}/${entries.length} present`,
    after: { batchId, date, session, present, total: entries.length },
  });

  revalidatePath("/attendance");
  revalidatePath("/dashboard");
  return { success: true, message: `Attendance saved for ${entries.length} trainees (${present} present).` };
}

export async function correctAttendance(formData: FormData) {
  const { user, error } = await guardAction("attendance.correct");
  if (error || !user) return { error: error ?? "Not permitted." };

  const recordId = field(formData, "recordId");
  const status = field(formData, "status");
  const note = field(formData, "note");

  if (!STATUSES.includes(status)) return { error: "Invalid attendance status." };
  if (note.length < 3) return { error: "A reason is required for every correction." };

  const record = await prisma.attendanceRecord.findUnique({
    where: { id: recordId },
    include: { trainee: { select: { fullName: true, admissionNo: true } } },
  });
  if (!record) return { error: "Attendance record not found." };
  if (record.status === status) return { error: "The record already has that status." };

  await prisma.attendanceRecord.update({
    where: { id: recordId },
    data: { status, note, markedBy: user.id },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "attendance.correct",
    action: "CORRECT_ATTENDANCE",
    entityType: "Attendance",
    entityId: recordId,
    summary: `${record.trainee.fullName} (${record.trainee.admissionNo}) ${record.date.toISOString().slice(0, 10)} ${record.session}: ${record.status} → ${status}`,
    reason: note,
    before: { status: record.status },
    after: { status },
  });

  revalidatePath("/attendance");
  return { success: true };
}
