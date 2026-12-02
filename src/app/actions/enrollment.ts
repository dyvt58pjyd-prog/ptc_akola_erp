"use server";

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field, isPhone } from "@/lib/form";
import { istToday, parseDate } from "@/lib/format";
import {
  TRAINEE_ROLE,
  ensureTraineeLogin,
  traineeInitialPassword,
  traineeUsername,
} from "@/lib/trainee-login";

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

async function nextReference(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `PTC/ENR/${year}/`;
  const count = await prisma.enrollment.count({ where: { reference: { startsWith: prefix } } });
  return `${prefix}${String(count + 1).padStart(4, "0")}`;
}

async function storePhoto(photo: File): Promise<string | null> {
  if (!(photo instanceof File) || photo.size === 0) return null;
  if (photo.size > MAX_PHOTO_BYTES) throw new Error("Photo must be 2 MB or smaller.");
  const extension = PHOTO_TYPES[photo.type];
  if (!extension) throw new Error("Photo must be a JPEG, PNG or WebP image.");
  const directory = path.join(process.cwd(), "public", "uploads", "enrollments");
  await mkdir(directory, { recursive: true });
  const name = `${randomUUID()}.${extension}`;
  await writeFile(path.join(directory, name), Buffer.from(await photo.arrayBuffer()));
  return `/uploads/enrollments/${name}`;
}

/* ------------------------------------------------------------ public submission */

export async function submitEnrollment(formData: FormData) {
  const chestNo = field(formData, "chestNo").replace(/^0+(?=\d)/, "");
  const fullName = field(formData, "fullName").toUpperCase();
  const dateOfBirth = parseDate(field(formData, "dateOfBirth"));
  const gender = field(formData, "gender");
  const maritalStatus = field(formData, "maritalStatus");
  const mobile = field(formData, "mobile").replace(/\s+/g, "");
  const district = field(formData, "district");
  const unit = field(formData, "unit");
  const education = field(formData, "education");
  const heightCm = Number(field(formData, "heightCm"));
  const weightKg = Number(field(formData, "weightKg"));
  const preferredBatchId = field(formData, "preferredBatchId");

  if (!/^\d{1,4}$/.test(chestNo)) return { error: "Chest number must be numeric (up to 4 digits)." };
  if (fullName.length < 3 || !/^[A-Z .'-]+$/.test(fullName)) {
    return { error: "Enter the full name in English letters as printed on your documents." };
  }
  if (!dateOfBirth) return { error: "Date of birth is required." };
  const age = (Date.now() - dateOfBirth.getTime()) / (365.25 * 86_400_000);
  if (age < 18 || age > 35) return { error: "Applicants must be between 18 and 35 years of age." };
  if (!["MALE", "FEMALE", "TRANSGENDER"].includes(gender)) return { error: "Select sex." };
  if (!["SINGLE", "MARRIED", "DIVORCED"].includes(maritalStatus)) return { error: "Select marital status." };
  if (!isPhone(mobile)) return { error: "Mobile number must be 10 digits." };
  if (!district) return { error: "Select the home district." };
  if (unit.length < 2) return { error: "Unit is required." };
  if (education.length < 2) return { error: "Education is required." };
  if (!Number.isFinite(heightCm) || heightCm < 140 || heightCm > 215) {
    return { error: "Height must be between 140 and 215 cm." };
  }
  if (!Number.isFinite(weightKg) || weightKg < 35 || weightKg > 140) {
    return { error: "Weight must be between 35 and 140 kg." };
  }
  if (!preferredBatchId) return { error: "Select the training batch you are joining." };

  // The batch fixes the sign-in name (<batch number>-<chest number>), so it is
  // required before anything is written.
  const batch = await prisma.batch.findUnique({
    where: { id: preferredBatchId },
    select: {
      id: true,
      code: true,
      number: true,
      name: true,
      status: true,
      capacity: true,
      _count: { select: { trainees: true } },
    },
  });
  if (!batch || batch.status !== "ACTIVE") return { error: "Select an active training batch." };
  if (batch._count.trainees >= batch.capacity) {
    return { error: `${batch.name} is full (${batch.capacity} trainees). Contact the centre office.` };
  }

  const username = traineeUsername(batch, chestNo);
  const inBatch = await prisma.trainee.findFirst({
    where: { batchId: batch.id, chestNo },
    select: { admissionNo: true },
  });
  if (inBatch) {
    return {
      error: `Chest number ${chestNo} is already admitted in ${batch.name} (${inBatch.admissionNo}). Contact the centre office to correct your details.`,
    };
  }
  if (await prisma.user.findUnique({ where: { username }, select: { id: true } })) {
    return {
      error: `Chest number ${chestNo} already has a sign-in for ${batch.name}. Contact the centre office if this is a mistake.`,
    };
  }

  const traineeRole = await prisma.role.findUnique({ where: { code: TRAINEE_ROLE }, select: { id: true } });
  if (!traineeRole) return { error: "The trainee role is not configured. Contact the centre office." };

  // A person already on the rolls, or with a live application, must not create a second record.
  const existingTrainee = await prisma.trainee.findFirst({ where: { mobile }, select: { admissionNo: true } });
  if (existingTrainee) {
    return {
      error: `This mobile number is already registered against admission ${existingTrainee.admissionNo}. Contact the centre office to correct your details.`,
    };
  }
  const pending = await prisma.enrollment.findFirst({ where: { mobile, status: "PENDING" } });
  if (pending) {
    return { error: `An application with this mobile number is already pending (reference ${pending.reference}).` };
  }

  let photoUrl: string | null = null;
  try {
    photoUrl = await storePhoto(formData.get("photo") as File);
  } catch (photoError) {
    return { error: photoError instanceof Error ? photoError.message : "The photograph could not be stored." };
  }

  const reference = await nextReference();

  // The sign-in is generated now, on submission: batch number and chest number
  // for the username, the recruit's own mobile number for the password.
  const account = await prisma.user.create({
    data: {
      username,
      fullName,
      passwordHash: await bcrypt.hash(traineeInitialPassword(mobile, chestNo), 10),
    },
  });
  await prisma.userRole.create({
    data: { userId: account.id, roleId: traineeRole.id, scope: "SELF" },
  });

  let enrollment;
  try {
    enrollment = await prisma.enrollment.create({
      data: {
        reference,
        chestNo,
      fullName,
      dateOfBirth,
      gender,
      religion: field(formData, "religion") || null,
      caste: field(formData, "caste") || null,
      category: field(formData, "category") || null,
      maritalStatus,
      mobile,
      whatsapp: field(formData, "whatsapp").replace(/\s+/g, "") || null,
      district,
      taluka: field(formData, "taluka") || null,
      address: field(formData, "address") || null,
      pincode: field(formData, "pincode") || null,
      policeStation: field(formData, "policeStation") || null,
      unit,
      education,
      bloodGroup: field(formData, "bloodGroup") || null,
      heightCm,
      weightKg,
      appointmentCategory: field(formData, "appointmentCategory") || null,
      appointmentType: field(formData, "appointmentType") || null,
      preferredBatchId,
        squadName: field(formData, "squadName") || null,
        photoUrl,
        userId: account.id,
        username,
      },
    });
  } catch (createError) {
    // Never leave an orphan sign-in behind if the application cannot be stored.
    await prisma.user.delete({ where: { id: account.id } }).catch(() => undefined);
    return {
      error:
        createError instanceof Error
          ? `The application could not be saved: ${createError.message}`
          : "The application could not be saved. Try again.",
    };
  }

  await audit({
    actorId: null,
    actorName: "Public enrolment",
    capability: null,
    action: "SUBMIT",
    entityType: "Enrollment",
    entityId: enrollment.id,
    summary: `Enrolment application ${reference} received from ${fullName} (${mobile}); sign-in ${username} created`,
    after: { reference, chestNo, district, preferredBatchId, batch: batch.code, username },
  });

  revalidatePath("/enrollments");
  revalidatePath("/dashboard");
  redirect(`/enroll/success?ref=${encodeURIComponent(reference)}`);
}

/* --------------------------------------------------------------- review queue */

async function nextAdmissionNo(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `PTC/AKL/${year}/`;
  const used = await prisma.trainee.findMany({
    where: { admissionNo: { startsWith: prefix } },
    select: { admissionNo: true },
  });
  const highest = used.reduce((max, row) => {
    const serial = Number(row.admissionNo.split("/").pop());
    return Number.isFinite(serial) && serial > max ? serial : max;
  }, 0);
  return `${prefix}${String(highest + 1).padStart(4, "0")}`;
}

export async function approveEnrollment(formData: FormData) {
  const { user, error } = await guardAction("trainee.create");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const batchId = field(formData, "batchId");
  const squadId = field(formData, "squadId") || null;

  if (!batchId) return { error: "Select the batch the recruit joins." };

  const enrollment = await prisma.enrollment.findUnique({ where: { id } });
  if (!enrollment) return { error: "Application not found." };
  if (enrollment.status !== "PENDING") return { error: "This application has already been decided." };

  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    include: { _count: { select: { trainees: true } }, squads: true },
  });
  if (!batch) return { error: "Batch not found." };
  if (batch._count.trainees >= batch.capacity) {
    return { error: `${batch.code} is at capacity (${batch.capacity}).` };
  }
  if (await prisma.trainee.findFirst({ where: { batchId, chestNo: enrollment.chestNo } })) {
    return { error: `Chest number ${enrollment.chestNo} is already used in ${batch.code}.` };
  }

  const chosen = squadId ? batch.squads.find((row) => row.id === squadId) : undefined;
  if (squadId && !chosen) return { error: "That squad does not belong to the selected batch." };
  const squad =
    chosen ??
    (enrollment.squadName
      ? batch.squads.find((row) => row.name.toLowerCase() === enrollment.squadName!.toLowerCase())
      : undefined);
  const admissionNo = await nextAdmissionNo();

  const trainee = await prisma.trainee.create({
    data: {
      admissionNo,
      chestNo: enrollment.chestNo,
      fullName: enrollment.fullName,
      dateOfBirth: enrollment.dateOfBirth,
      gender: enrollment.gender,
      bloodGroup: enrollment.bloodGroup,
      mobile: enrollment.mobile,
      district: enrollment.district,
      unit: enrollment.unit,
      education: enrollment.education,
      joiningDate: istToday(),
      status: "IN_TRAINING",
      photoUrl: enrollment.photoUrl,
      batchId,
      squadId: squad?.id ?? null,
    },
  });

  // The sign-in was created at submission; link that account rather than issuing
  // a second one. `ensureTraineeLogin` repairs the name if the admitted batch
  // differs from the one the applicant selected.
  const submittedUser = enrollment.userId
    ? await prisma.user.findUnique({ where: { id: enrollment.userId }, select: { id: true } })
    : null;
  if (submittedUser) {
    await prisma.trainee.update({ where: { id: trainee.id }, data: { userId: submittedUser.id } });
  }
  const login = await ensureTraineeLogin(trainee.id);

  await prisma.enrollment.update({
    where: { id },
    data: {
      status: "APPROVED",
      traineeId: trainee.id,
      decisionNote: `Admitted as ${admissionNo} in ${batch.code}${squad ? ` / squad ${squad.name}` : ""}`,
      decidedByName: user.fullName,
      decidedAt: new Date(),
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "trainee.create",
    action: "APPROVE_ENROLMENT",
    entityType: "Enrollment",
    entityId: id,
    summary: `Approved ${enrollment.reference}: ${enrollment.fullName} admitted as ${admissionNo} to ${batch.code}`,
    before: { status: "PENDING" },
    after: { status: "APPROVED", traineeId: trainee.id, admissionNo, batchId, squadId: squad?.id ?? null },
  });

  revalidatePath("/enrollments");
  revalidatePath("/trainees");
  revalidatePath("/dashboard");
  return {
    success: true,
    message: `${enrollment.fullName} admitted as ${admissionNo} in ${batch.name}.${
      login ? ` Cadet signs in as ${login.username} with their registered mobile number.` : ""
    }`,
  };
}

export async function rejectEnrollment(formData: FormData) {
  const { user, error } = await guardAction("trainee.create");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const note = field(formData, "note");
  if (note.trim().length < 5) return { error: "Record the reason for rejection." };

  const enrollment = await prisma.enrollment.findUnique({ where: { id } });
  if (!enrollment) return { error: "Application not found." };
  if (enrollment.status !== "PENDING") return { error: "This application has already been decided." };

  await prisma.enrollment.update({
    where: { id },
    data: { status: "REJECTED", decisionNote: note, decidedByName: user.fullName, decidedAt: new Date() },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "trainee.create",
    action: "REJECT_ENROLMENT",
    entityType: "Enrollment",
    entityId: id,
    summary: `Rejected ${enrollment.reference} (${enrollment.fullName})`,
    reason: note,
    before: { status: "PENDING" },
    after: { status: "REJECTED" },
  });

  revalidatePath("/enrollments");
  revalidatePath("/dashboard");
  return { success: true };
}
