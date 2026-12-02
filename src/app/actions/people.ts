"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field, isPhone } from "@/lib/form";
import { parseDate } from "@/lib/format";
import { ensureTraineeLogin } from "@/lib/trainee-login";

function refresh(...paths: string[]) {
  for (const path of ["/dashboard", ...paths]) revalidatePath(path);
}

export async function admitTrainee(formData: FormData) {
  const { user, error } = await guardAction("trainee.create");
  if (error || !user) return { error: error ?? "Not permitted." };

  const admissionNo = field(formData, "admissionNo").toUpperCase();
  const chestNo = field(formData, "chestNo").replace(/^0+(?=\d)/, "");
  const fullName = field(formData, "fullName").toUpperCase();
  const dateOfBirth = parseDate(field(formData, "dateOfBirth"));
  const gender = field(formData, "gender") || null;
  const bloodGroup = field(formData, "bloodGroup") || null;
  const mobile = field(formData, "mobile");
  const district = field(formData, "district") || null;
  const unit = field(formData, "unit") || district;
  const education = field(formData, "education") || null;
  const joiningDate = parseDate(field(formData, "joiningDate"));
  const batchId = field(formData, "batchId") || null;

  if (!/^[A-Z0-9/-]{6,30}$/.test(admissionNo)) {
    return { error: "Admission number must be 6–30 characters (letters, numbers, / or -)." };
  }
  if (!chestNo || !/^\d{1,4}$/.test(chestNo)) return { error: "Chest number must be numeric." };
  if (fullName.length < 3) return { error: "Full name is required." };
  if (!joiningDate) return { error: "Joining date is required." };
  if (mobile && !isPhone(mobile)) return { error: "Mobile number must be 10 digits." };
  if (dateOfBirth && dateOfBirth > new Date()) return { error: "Date of birth cannot be in the future." };

  if (await prisma.trainee.findUnique({ where: { admissionNo } })) {
    return { error: `Admission number ${admissionNo} already exists.` };
  }

  if (batchId) {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      include: { _count: { select: { trainees: true } } },
    });
    if (!batch) return { error: "Batch not found." };
    if (batch._count.trainees >= batch.capacity) {
      return { error: `${batch.name} is at capacity (${batch.capacity}).` };
    }
    const duplicateChest = await prisma.trainee.findFirst({ where: { batchId, chestNo } });
    if (duplicateChest) {
      return { error: `Chest number ${chestNo} is already used in ${batch.name}.` };
    }
  }

  const trainee = await prisma.trainee.create({
    data: {
      admissionNo,
      chestNo,
      fullName,
      dateOfBirth,
      gender,
      bloodGroup,
      mobile: mobile || null,
      district,
      unit,
      education,
      joiningDate,
      batchId,
      status: "IN_TRAINING",
    },
  });

  // Every admitted recruit gets a sign-in of their own; the office hands over
  // the admission number and first password in person.
  const login = await ensureTraineeLogin(trainee.id);

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "trainee.create",
    action: "ADMIT",
    entityType: "Trainee",
    entityId: trainee.id,
    summary: `Admitted ${fullName} (${admissionNo})${batchId ? " to a batch" : ""}`,
    after: { admissionNo, chestNo, fullName, batchId },
  });

  refresh("/trainees");
  return {
    success: true,
    message: `${fullName} admitted with admission number ${admissionNo}.${
      login ? ` Sign-in ${login.username} created; first password ${login.password}.` : ""
    }`,
  };
}

export async function setTraineeStatus(formData: FormData) {
  const { user, error } = await guardAction("trainee.archive");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const status = field(formData, "status");
  const note = field(formData, "note");
  const allowed = ["IN_TRAINING", "COMPLETED", "RETURNED", "ARCHIVED"];

  if (!allowed.includes(status)) return { error: "Invalid trainee status." };
  if ((status === "RETURNED" || status === "ARCHIVED") && note.length < 3) {
    return { error: "Record a reason before returning or archiving a trainee." };
  }

  const trainee = await prisma.trainee.findUnique({ where: { id } });
  if (!trainee) return { error: "Trainee not found." };

  await prisma.trainee.update({ where: { id }, data: { status } });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "trainee.archive",
    action: "STATUS_CHANGE",
    entityType: "Trainee",
    entityId: id,
    summary: `${trainee.fullName} (${trainee.admissionNo}): ${trainee.status} → ${status}`,
    reason: note || null,
    before: { status: trainee.status },
    after: { status },
  });

  refresh("/trainees", `/trainees/${id}`);
  return { success: true };
}

export async function createBatch(formData: FormData) {
  const { user, error } = await guardAction("batch.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const code = field(formData, "code").toUpperCase();
  const number = field(formData, "number").replace(/\D/g, "") || null;
  const name = field(formData, "name");
  const startDate = parseDate(field(formData, "startDate"));
  const endDate = parseDate(field(formData, "endDate"));
  const capacity = Number(field(formData, "capacity")) || 120;
  const courseId = field(formData, "courseId") || null;

  if (!/^[A-Z0-9-]{4,20}$/.test(code)) return { error: "Batch code must be 4–20 characters (A–Z, 0–9, -)." };
  if (number && !/^\d{1,4}$/.test(number)) return { error: "Batch number must be 1–4 digits (for example 70)." };
  if (name.length < 3) return { error: "Batch name is required." };
  if (!startDate || !endDate) return { error: "Both batch dates are required." };
  if (endDate <= startDate) return { error: "End date must be after the start date." };
  if (capacity < 1 || capacity > 500) return { error: "Capacity must be between 1 and 500." };
  if (await prisma.batch.findUnique({ where: { code } })) return { error: "That batch code already exists." };

  const batch = await prisma.batch.create({
    data: { code, number, name, startDate, endDate, capacity, courseId, status: "ACTIVE" },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "batch.manage",
    action: "CREATE",
    entityType: "Batch",
    entityId: batch.id,
    summary: `Created batch ${name} (${code})${number ? `, batch number ${number}` : ""}`,
    after: { code, number, name, startDate, endDate, capacity },
  });

  refresh("/batches");
  return { success: true, message: `Batch ${code} created.` };
}

export async function createSquad(formData: FormData) {
  const { user, error } = await guardAction("batch.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const batchId = field(formData, "batchId");
  const name = field(formData, "name").toUpperCase();

  if (!batchId) return { error: "Select a batch." };
  if (!/^[A-Z0-9-]{1,12}$/.test(name)) return { error: "Squad name must be 1–12 characters." };

  const batch = await prisma.batch.findUnique({ where: { id: batchId } });
  if (!batch) return { error: "Batch not found." };
  if (await prisma.squad.findUnique({ where: { batchId_name: { batchId, name } } })) {
    return { error: "That squad already exists in this batch." };
  }

  const squad = await prisma.squad.create({ data: { batchId, name } });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "batch.manage",
    action: "CREATE",
    entityType: "Squad",
    entityId: squad.id,
    summary: `Created squad ${name} in ${batch.code}`,
  });

  refresh("/batches");
  return { success: true, message: `Squad ${name} created.` };
}

export async function assignTrainer(formData: FormData) {
  const { user, error } = await guardAction("batch.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const batchId = field(formData, "batchId");
  const userId = field(formData, "userId");

  const [batch, trainer] = await Promise.all([
    prisma.batch.findUnique({ where: { id: batchId } }),
    prisma.user.findUnique({ where: { id: userId }, include: { roles: { include: { role: true } } } }),
  ]);
  if (!batch) return { error: "Batch not found." };
  if (!trainer) return { error: "User not found." };
  if (!trainer.roles.some((assignment) => assignment.role.code === "TRAINER")) {
    return { error: "Only accounts holding the Instructor role can be assigned to a batch." };
  }

  await prisma.batchTrainer.upsert({
    where: { batchId_userId: { batchId, userId } },
    update: {},
    create: { batchId, userId },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "batch.manage",
    action: "ASSIGN_TRAINER",
    entityType: "Batch",
    entityId: batchId,
    summary: `Assigned ${trainer.fullName} to ${batch.code}`,
  });

  refresh("/batches");
  return { success: true, message: `${trainer.fullName} assigned to ${batch.code}.` };
}

export async function createStaff(formData: FormData) {
  const { user, error } = await guardAction("staff.create");
  if (error || !user) return { error: error ?? "Not permitted." };

  const employeeCode = field(formData, "employeeCode").toUpperCase();
  const fullName = field(formData, "fullName");
  const designation = field(formData, "designation");
  const rank = field(formData, "rank") || null;
  const departmentId = field(formData, "departmentId") || null;
  const mobile = field(formData, "mobile");
  const email = field(formData, "email") || null;
  const joiningDate = parseDate(field(formData, "joiningDate"));

  if (!/^[A-Z0-9/-]{3,24}$/.test(employeeCode)) return { error: "Employee code must be 3–24 characters." };
  if (fullName.length < 3) return { error: "Full name is required." };
  if (designation.length < 2) return { error: "Designation is required." };
  if (mobile && !isPhone(mobile)) return { error: "Mobile number must be 10 digits." };
  if (await prisma.staff.findUnique({ where: { employeeCode } })) {
    return { error: `Employee code ${employeeCode} already exists.` };
  }

  const staff = await prisma.staff.create({
    data: { employeeCode, fullName, designation, rank, departmentId, mobile: mobile || null, email, joiningDate },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "staff.create",
    action: "CREATE",
    entityType: "Staff",
    entityId: staff.id,
    summary: `Registered ${fullName} (${employeeCode}) as ${designation}`,
    after: { employeeCode, fullName, designation, departmentId },
  });

  refresh("/staff");
  return { success: true, message: `${fullName} registered.` };
}

export async function setStaffStatus(formData: FormData) {
  const { user, error } = await guardAction("staff.update");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const status = field(formData, "status");
  const allowed = ["ACTIVE", "ON_LEAVE", "TRANSFERRED", "RETIRED"];
  if (!allowed.includes(status)) return { error: "Invalid status." };

  const staff = await prisma.staff.findUnique({ where: { id } });
  if (!staff) return { error: "Staff record not found." };

  await prisma.staff.update({ where: { id }, data: { status } });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "staff.update",
    action: "STATUS_CHANGE",
    entityType: "Staff",
    entityId: id,
    summary: `${staff.fullName}: ${staff.status} → ${status}`,
    before: { status: staff.status },
    after: { status },
  });

  refresh("/staff");
  return { success: true };
}
