"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction, visibleBatchIds } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { parseDate } from "@/lib/format";

const KINDS = ["THEORY", "PRACTICAL", "PT", "DRILL", "WEAPON"];

export async function createAssessment(formData: FormData) {
  const { user, error } = await guardAction("exam.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const title = field(formData, "title");
  const kind = field(formData, "kind").toUpperCase();
  const date = parseDate(field(formData, "date"));
  const maxMarks = Number(field(formData, "maxMarks")) || 100;
  const passMarks = Number(field(formData, "passMarks")) || 40;
  const batchId = field(formData, "batchId");
  const subjectId = field(formData, "subjectId") || null;

  if (title.length < 3) return { error: "Assessment title is required." };
  if (!KINDS.includes(kind)) return { error: "Invalid assessment type." };
  if (!date) return { error: "Assessment date is required." };
  if (maxMarks < 1 || maxMarks > 500) return { error: "Maximum marks must be between 1 and 500." };
  if (passMarks < 0 || passMarks > maxMarks) return { error: "Pass marks cannot exceed maximum marks." };
  if (!batchId) return { error: "Select a batch." };

  const scope = await visibleBatchIds(user);
  if (scope !== null && !scope.includes(batchId)) return { error: "You are not assigned to this batch." };

  if (await prisma.assessment.findFirst({ where: { title, batchId } })) {
    return { error: "An assessment with that title already exists for this batch." };
  }

  const batch = await prisma.batch.findUnique({ where: { id: batchId }, select: { code: true } });
  const assessment = await prisma.assessment.create({
    data: { title, kind, date, maxMarks, passMarks, batchId, subjectId },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "exam.manage",
    action: "CREATE",
    entityType: "Assessment",
    entityId: assessment.id,
    summary: `Created ${kind.toLowerCase()} assessment “${title}” for ${batch?.code ?? "batch"} (${maxMarks} marks)`,
    after: { title, kind, date, maxMarks, passMarks, batchId },
  });

  revalidatePath("/exams");
  return { success: true, message: `Assessment “${title}” created.` };
}

export async function saveMarks(formData: FormData) {
  const { user, error } = await guardAction("exam.marks");
  if (error || !user) return { error: error ?? "Not permitted." };

  const assessmentId = field(formData, "assessmentId");
  const assessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    include: { batch: { select: { code: true } } },
  });
  if (!assessment) return { error: "Assessment not found." };

  const scope = await visibleBatchIds(user);
  if (scope !== null && !scope.includes(assessment.batchId)) {
    return { error: "You are not assigned to this batch." };
  }

  const trainees = await prisma.trainee.findMany({
    where: { batchId: assessment.batchId, status: "IN_TRAINING" },
    select: { id: true },
  });
  const allowed = new Set(trainees.map((trainee) => trainee.id));
  const rows: { traineeId: string; marks: number | null; absent: boolean }[] = [];

  for (const traineeId of allowed) {
    const absent = formData.get(`a:${traineeId}`) === "on";
    const raw = String(formData.get(`m:${traineeId}`) ?? "").trim();

    if (!absent && raw === "") continue; // untouched row
    if (!absent) {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0 || value > assessment.maxMarks) {
        return { error: `Marks must be between 0 and ${assessment.maxMarks}.` };
      }
      rows.push({ traineeId, marks: value, absent: false });
    } else {
      rows.push({ traineeId, marks: null, absent: true });
    }
  }

  if (rows.length === 0) return { error: "No marks were entered." };

  await prisma.$transaction(
    rows.map((row) =>
      prisma.mark.upsert({
        where: { assessmentId_traineeId: { assessmentId, traineeId: row.traineeId } },
        update: { marks: row.marks, absent: row.absent, enteredBy: user.fullName },
        create: {
          assessmentId,
          traineeId: row.traineeId,
          marks: row.marks,
          absent: row.absent,
          enteredBy: user.fullName,
        },
      })
    )
  );

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "exam.marks",
    action: "SAVE_MARKS",
    entityType: "Assessment",
    entityId: assessmentId,
    summary: `Marks saved for “${assessment.title}” (${assessment.batch.code}): ${rows.length} trainees`,
    after: { count: rows.length },
  });

  revalidatePath(`/exams/${assessmentId}`);
  revalidatePath("/exams");
  return { success: true, message: `Marks saved for ${rows.length} trainees.` };
}
