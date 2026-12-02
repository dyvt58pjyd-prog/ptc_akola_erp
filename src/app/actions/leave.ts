"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction, isCommandAuthority } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { eachDay, parseDate, formatDate } from "@/lib/format";
import { sendSms } from "@/lib/sms";

const TYPES = ["CASUAL", "MEDICAL", "SPECIAL"];

export async function applyLeave(formData: FormData) {
  const { user, error } = await guardAction("leave.apply");
  if (error || !user) return { error: error ?? "Not permitted." };

  const combined = field(formData, "person");
  const [personType, personId] = combined.split(":");
  const leaveType = field(formData, "leaveType").toUpperCase();
  const fromDate = parseDate(field(formData, "fromDate"));
  const toDate = parseDate(field(formData, "toDate"));
  const reason = field(formData, "reason");

  if (!["TRAINEE", "STAFF"].includes(personType) || !personId) return { error: "Select an applicant." };
  if (!TYPES.includes(leaveType)) return { error: "Select a valid leave type." };
  if (!fromDate || !toDate) return { error: "Both dates are required." };
  if (toDate < fromDate) return { error: "The end date cannot be before the start date." };
  if (reason.length < 5) return { error: "Give a brief reason (at least 5 characters)." };

  const days = eachDay(fromDate, toDate).length;
  if (days > 90) return { error: "A single application cannot exceed 90 days." };

  const applicant =
    personType === "TRAINEE"
      ? await prisma.trainee.findUnique({ where: { id: personId }, select: { fullName: true, admissionNo: true } })
      : await prisma.staff.findUnique({ where: { id: personId }, select: { fullName: true, employeeCode: true } });
  if (!applicant) return { error: "The selected applicant was not found." };

  const overlap = await prisma.leaveApplication.findFirst({
    where: {
      ...(personType === "TRAINEE" ? { traineeId: personId } : { staffId: personId }),
      status: { in: ["PENDING", "APPROVED"] },
      fromDate: { lte: toDate },
      toDate: { gte: fromDate },
    },
  });
  if (overlap) return { error: "An overlapping leave application already exists." };

  const application = await prisma.leaveApplication.create({
    data: {
      applicantType: personType,
      leaveType,
      fromDate,
      toDate,
      days,
      reason,
      traineeId: personType === "TRAINEE" ? personId : null,
      staffId: personType === "STAFF" ? personId : null,
    },
  });

  const label =
    "admissionNo" in applicant ? `${applicant.fullName} (${applicant.admissionNo})` : `${applicant.fullName} (${applicant.employeeCode})`;

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "leave.apply",
    action: "CREATE",
    entityType: "LeaveApplication",
    entityId: application.id,
    summary: `${leaveType} leave for ${label}: ${days} day(s)`,
    after: { leaveType, fromDate, toDate, days },
  });

  revalidatePath("/leave");
  return { success: true, message: `${days}-day ${leaveType.toLowerCase()} leave submitted for approval.` };
}

export async function decideLeave(formData: FormData) {
  const { user, error } = await guardAction("leave.approve");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const decision = field(formData, "decision");
  const note = field(formData, "note");

  if (!["APPROVED", "REJECTED"].includes(decision)) return { error: "Invalid decision." };
  if (decision === "REJECTED" && note.trim().length < 3) return { error: "A rejection reason is required." };

  const application = await prisma.leaveApplication.findUnique({
    where: { id },
    include: {
      trainee: { select: { id: true, fullName: true, admissionNo: true, chestNo: true, mobile: true } },
      staff: { select: { fullName: true } },
    },
  });
  if (!application) return { error: "Application not found." };
  if (application.status !== "PENDING") return { error: "Only pending applications can be decided." };
  if (application.applicantType === "TRAINEE" && !isCommandAuthority(user)) {
    return { error: "Cadet leave is sanctioned by the Principal or Vice Principal." };
  }

  await prisma.leaveApplication.update({
    where: { id },
    data: {
      status: decision,
      decidedBy: user.id,
      decidedByName: user.fullName,
      decidedAt: new Date(),
      decisionNote: note || null,
    },
  });

  // Approved trainee leave writes the attendance register in the same action so
  // the leave record and the daily register can never disagree.
  if (decision === "APPROVED" && application.applicantType === "TRAINEE" && application.traineeId) {
    for (const day of eachDay(application.fromDate, application.toDate)) {
      for (const session of ["MORNING", "AFTERNOON"]) {
        await prisma.attendanceRecord.upsert({
          where: { traineeId_date_session: { traineeId: application.traineeId, date: day, session } },
          update: { status: "LEAVE", note: `${application.leaveType} leave (approved)`, markedBy: user.id },
          create: {
            traineeId: application.traineeId,
            date: day,
            session,
            status: "LEAVE",
            note: `${application.leaveType} leave (approved)`,
            markedBy: user.id,
          },
        });
      }
    }
  }

  const label = application.trainee
    ? `${application.trainee.fullName} (${application.trainee.admissionNo})`
    : `${application.staff?.fullName ?? "staff member"}`;

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "leave.approve",
    action: decision,
    entityType: "LeaveApplication",
    entityId: id,
    summary: `${decision} ${application.leaveType} leave for ${label}`,
    reason: note || null,
    before: { status: application.status },
    after: { status: decision, decidedBy: user.fullName },
  });

  revalidatePath("/leave");
  revalidatePath("/attendance");
  revalidatePath("/dashboard");

  // The recruit hears the decision on the number on record. A messaging outage
  // must never roll back or block the decision itself, so the attempt is logged
  // to the SMS outbox and its failure is reported alongside, not thrown.
  let smsNote = "";
  const trainee = application.trainee;
  if (trainee?.mobile) {
    const period =
      application.fromDate.getTime() === application.toDate.getTime()
        ? formatDate(application.fromDate)
        : `${formatDate(application.fromDate)} to ${formatDate(application.toDate)}`;
    const body = `PTC Akola: ${application.leaveType.toLowerCase()} leave for chest ${trainee.chestNo} is ${decision.toLowerCase()} for ${period} (${application.days} day(s)).${note ? ` Remark: ${note.slice(0, 80)}` : ""} - Office`;
    try {
      const result = await sendSms(trainee.mobile, body);
      await prisma.smsMessage.create({
        data: {
          to: trainee.mobile.replace(/\D/g, "").length === 10 ? `+91${trainee.mobile.replace(/\D/g, "")}` : trainee.mobile,
          recipient: `Chest ${trainee.chestNo} · ${trainee.fullName}`,
          traineeId: trainee.id,
          category: application.leaveType === "OUTPASS" ? "OUTPASS" : "LEAVE",
          body,
          status: result.ok ? result.status : "FAILED",
          providerId: result.providerId ?? null,
          error: result.ok ? null : (result.error ?? "The message was refused."),
          sentById: user.id,
          sentByName: user.fullName,
        },
      });
      smsNote = result.ok ? " The recruit has been informed by SMS." : " The SMS could not be queued; see SMS alerts for the reason.";
    } catch {
      smsNote = " The SMS could not be queued; see SMS alerts for the reason.";
    }
    revalidatePath("/alerts");
  } else if (trainee) {
    smsNote = " No mobile number is on record, so no SMS was sent.";
  }

  return { success: true, message: `Application ${decision.toLowerCase()}.${smsNote}` };
}
