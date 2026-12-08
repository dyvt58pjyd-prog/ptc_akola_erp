import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { can, getCurrentUser, visibleBatchIds, type CurrentUser } from "@/lib/auth";
import { csvResponse, toCsv } from "@/lib/csv";
import { parseDate } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * One download route for every register.
 *
 * Each export is guarded by the same capability that protects the screen it
 * mirrors, so an instructor downloads only their own batches and a clerk cannot
 * pull the finance ledger. Filters in the query string match the register's
 * filter bar, so "export" means "export what I am looking at".
 */

type Register = {
  permission: string;
  columns: string[];
  rows: (params: URLSearchParams, user: CurrentUser) => Promise<unknown[][]>;
};

const iso = (value: Date | null | undefined) => (value ? value.toISOString().slice(0, 10) : "");
const stamp = (value: Date | null | undefined) => (value ? value.toISOString() : "");

function dateRange(params: URLSearchParams) {
  const from = parseDate(params.get("from") ?? "");
  const to = parseDate(params.get("to") ?? "");
  const range = from || to ? { gte: from ?? undefined, lte: to ?? undefined } : undefined;
  return { from, to, range };
}

const REGISTERS: Record<string, Register> = {
  trainees: {
    permission: "trainee.read",
    columns: [
      "Chest no",
      "Name",
      "Admission no",
      "Batch",
      "Squad",
      "Status",
      "Date of birth",
      "Gender",
      "Blood group",
      "Mobile",
      "District",
      "Unit",
      "Education",
      "Joining date",
    ],
    rows: async (params, user) => {
      const scope = await visibleBatchIds(user);
      const q = (params.get("q") ?? "").trim();
      const batchId = params.get("batch") || undefined;
      const status = params.get("status") || undefined;
      const rows = await prisma.trainee.findMany({
        where: {
          ...(batchId ? { batchId } : scope ? { batchId: { in: scope } } : {}),
          ...(status ? { status } : {}),
          ...(q
            ? {
                OR: [
                  { fullName: { contains: q, mode: "insensitive" as const } },
                  { admissionNo: { contains: q, mode: "insensitive" as const } },
                  { chestNo: { contains: q } },
                  { district: { contains: q, mode: "insensitive" as const } },
                ],
              }
            : {}),
        },
        include: { batch: { select: { code: true } }, squad: { select: { name: true } } },
      });
      rows.sort(
        (a, b) =>
          (a.batch?.code ?? "").localeCompare(b.batch?.code ?? "") || Number(a.chestNo) - Number(b.chestNo)
      );
      return rows.map((row) => [
        row.chestNo,
        row.fullName,
        row.admissionNo,
        row.batch?.code ?? "",
        row.squad?.name ?? "",
        row.status,
        iso(row.dateOfBirth),
        row.gender ?? "",
        row.bloodGroup ?? "",
        row.mobile ?? "",
        row.district ?? "",
        row.unit ?? "",
        row.education ?? "",
        iso(row.joiningDate),
      ]);
    },
  },

  enrolments: {
    permission: "trainee.create",
    columns: ["Reference", "Chest no", "Name", "Mobile", "District", "Batch", "Status", "Submitted"],
    rows: async (params) => {
      const status = params.get("status") || undefined;
      const rows = await prisma.enrollment.findMany({
        where: status ? { status } : {},
        include: { preferredBatch: { select: { code: true } } },
        orderBy: { createdAt: "desc" },
      });
      return rows.map((row) => [
        row.reference,
        row.chestNo,
        row.fullName,
        row.mobile,
        row.district ?? "",
        row.preferredBatch?.code ?? "",
        row.status,
        stamp(row.createdAt),
      ]);
    },
  },

  staff: {
    permission: "staff.read",
    columns: ["Employee code", "Name", "Designation", "Rank", "Department", "Mobile", "Email", "Status", "Joined"],
    rows: async (params) => {
      const q = (params.get("q") ?? "").trim();
      const status = params.get("status") || undefined;
      const dept = params.get("dept") || undefined;
      const rows = await prisma.staff.findMany({
        where: {
          ...(status ? { status } : {}),
          ...(dept ? { departmentId: dept } : {}),
          ...(q
            ? {
                OR: [
                  { fullName: { contains: q, mode: "insensitive" as const } },
                  { employeeCode: { contains: q, mode: "insensitive" as const } },
                  { mobile: { contains: q } },
                ],
              }
            : {}),
        },
        include: { department: { select: { name: true } } },
        orderBy: { employeeCode: "asc" },
      });
      return rows.map((row) => [
        row.employeeCode,
        row.fullName,
        row.designation,
        row.rank ?? "",
        row.department?.name ?? "",
        row.mobile ?? "",
        row.email ?? "",
        row.status,
        iso(row.joiningDate),
      ]);
    },
  },

  attendance: {
    permission: "attendance.read",
    columns: ["Date", "Session", "Chest no", "Name", "Batch", "Status", "Note", "Marked by"],
    rows: async (params, user) => {
      const scope = await visibleBatchIds(user);
      const { range } = dateRange(params);
      const batchId = params.get("batch") || undefined;
      const rows = await prisma.attendanceRecord.findMany({
        where: {
          ...(range ? { date: range } : {}),
          ...(batchId ? { trainee: { batchId } } : scope ? { trainee: { batchId: { in: scope } } } : {}),
        },
        include: {
          trainee: { select: { chestNo: true, fullName: true, batch: { select: { code: true } } } },
          marker: { select: { fullName: true } },
        },
        orderBy: [{ date: "desc" }, { session: "asc" }],
        take: 20000,
      });
      return rows.map((row) => [
        iso(row.date),
        row.session,
        row.trainee.chestNo,
        row.trainee.fullName,
        row.trainee.batch?.code ?? "",
        row.status,
        row.note ?? "",
        row.marker?.fullName ?? "",
      ]);
    },
  },

  leave: {
    permission: "leave.read",
    columns: ["Applicant", "Type", "Leave type", "From", "To", "Days", "Status", "Reason", "Decided by", "Decided at"],
    rows: async (params) => {
      const { range } = dateRange(params);
      const status = params.get("status") || undefined;
      const applicantType = params.get("type") || undefined;
      const rows = await prisma.leaveApplication.findMany({
        where: {
          ...(status ? { status } : {}),
          ...(applicantType ? { applicantType } : {}),
          ...(range ? { fromDate: range } : {}),
        },
        include: {
          trainee: { select: { fullName: true, chestNo: true } },
          staff: { select: { fullName: true, employeeCode: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20000,
      });
      return rows.map((row) => [
        row.trainee ? `${row.trainee.chestNo} ${row.trainee.fullName}` : row.staff?.fullName ?? "",
        row.applicantType,
        row.leaveType,
        iso(row.fromDate),
        iso(row.toDate),
        row.days,
        row.status,
        row.reason,
        row.decidedByName ?? "",
        stamp(row.decidedAt),
      ]);
    },
  },

  outpasses: {
    permission: "outpass.read",
    columns: ["Pass no", "Chest no", "Name", "Purpose", "Destination", "From", "To", "Status", "Issued by"],
    rows: async (params) => {
      const status = params.get("status") || undefined;
      const { range } = dateRange(params);
      const rows = await prisma.gatePass.findMany({
        where: { ...(status ? { status } : {}), ...(range ? { fromAt: range } : {}) },
        include: { trainee: { select: { chestNo: true, fullName: true } } },
        orderBy: { issuedAt: "desc" },
        take: 20000,
      });
      return rows.map((row) => [
        row.passNo,
        row.trainee.chestNo,
        row.trainee.fullName,
        row.purpose,
        row.destination,
        stamp(row.fromAt),
        stamp(row.toAt),
        row.status,
        row.issuedByName,
      ]);
    },
  },

  exams: {
    permission: "exam.read",
    columns: ["Assessment", "Kind", "Batch", "Subject", "Date", "Max", "Pass", "Marks entered", "Passed", "Failed"],
    rows: async (params) => {
      const batchId = params.get("batch") || undefined;
      const rows = await prisma.assessment.findMany({
        where: batchId ? { batchId } : {},
        include: {
          batch: { select: { code: true } },
          subject: { select: { name: true } },
          marks: { select: { marks: true, absent: true } },
        },
        orderBy: { date: "desc" },
      });
      return rows.map((row) => {
        const entered = row.marks.filter((mark) => mark.marks !== null);
        const passed = entered.filter((mark) => (mark.marks ?? 0) >= row.passMarks).length;
        return [
          row.title,
          row.kind,
          row.batch.code,
          row.subject?.name ?? "",
          iso(row.date),
          row.maxMarks,
          row.passMarks,
          entered.length,
          passed,
          entered.length - passed,
        ];
      });
    },
  },

  finance: {
    permission: "finance.read",
    columns: ["Date", "Head", "Vendor", "Description", "Amount (INR)", "Status", "Approved by", "Approved at"],
    rows: async (params) => {
      const { range } = dateRange(params);
      const status = params.get("status") || undefined;
      const rows = await prisma.expense.findMany({
        where: { ...(status ? { status } : {}), ...(range ? { expenseDate: range } : {}) },
        include: { head: { select: { code: true, name: true } } },
        orderBy: { expenseDate: "desc" },
      });
      return rows.map((row) => [
        iso(row.expenseDate),
        `${row.head.code} ${row.head.name}`,
        row.vendor,
        row.description,
        (row.amountPaise / 100).toFixed(2),
        row.status,
        row.approvedByName ?? "",
        stamp(row.approvedAt),
      ]);
    },
  },

  stores: {
    permission: "stores.read",
    columns: ["Date", "Item code", "Item", "Type", "Quantity", "Unit", "Reference", "Issued to", "Note"],
    rows: async (params) => {
      const { range } = dateRange(params);
      const rows = await prisma.stockEntry.findMany({
        where: range ? { createdAt: range } : {},
        include: { item: { select: { code: true, name: true, unit: true } } },
        orderBy: { createdAt: "desc" },
        take: 20000,
      });
      return rows.map((row) => [
        iso(row.createdAt),
        row.item.code,
        row.item.name,
        row.type,
        row.quantity,
        row.item.unit,
        row.reference ?? "",
        row.issuedToName ?? "",
        row.note ?? "",
      ]);
    },
  },

  vehicles: {
    permission: "vehicle.read",
    columns: ["Registration", "Kind", "Model", "Driver", "Insurance expiry", "Fitness expiry", "Odometer", "Status"],
    rows: async () => {
      const rows = await prisma.vehicle.findMany({ orderBy: { registration: "asc" } });
      return rows.map((row) => [
        row.registration,
        row.kind,
        row.model ?? "",
        row.driverName ?? "",
        iso(row.insuranceExpiry),
        iso(row.fitnessExpiry),
        row.odometer,
        row.status,
      ]);
    },
  },

  hostel: {
    permission: "hostel.read",
    columns: ["Block", "Room", "Bed", "Chest no", "Name", "Allocated", "Vacated"],
    rows: async () => {
      const rows = await prisma.hostelAllocation.findMany({
        include: {
          bed: { include: { room: { include: { block: { select: { name: true } } } } } },
          trainee: { select: { chestNo: true, fullName: true } },
        },
        orderBy: { allocatedAt: "desc" },
      });
      return rows.map((row) => [
        row.bed.room.block.name,
        row.bed.room.roomNumber,
        row.bed.bedNumber,
        row.trainee.chestNo,
        row.trainee.fullName,
        iso(row.allocatedAt),
        iso(row.vacatedAt),
      ]);
    },
  },

  audit: {
    permission: "audit.read",
    columns: ["When", "Actor", "Action", "Entity", "Entity id", "Capability", "Summary", "Reason"],
    rows: async (params) => {
      const q = (params.get("q") ?? "").trim();
      const { range } = dateRange(params);
      const rows = await prisma.auditLog.findMany({
        where: {
          ...(range ? { createdAt: range } : {}),
          ...(q
            ? {
                OR: [
                  { summary: { contains: q, mode: "insensitive" as const } },
                  { actorName: { contains: q, mode: "insensitive" as const } },
                  { action: { contains: q, mode: "insensitive" as const } },
                  { entityType: { contains: q, mode: "insensitive" as const } },
                ],
              }
            : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 50000,
      });
      return rows.map((row) => [
        stamp(row.createdAt),
        row.actorName ?? "system",
        row.action,
        row.entityType,
        row.entityId ?? "",
        row.capability ?? "",
        row.summary ?? "",
        row.reason ?? "",
      ]);
    },
  },

  notices: {
    permission: "notice.read",
    columns: ["Title", "Audience", "Batch", "Published", "Expires", "Public", "Author"],
    rows: async () => {
      const rows = await prisma.announcement.findMany({
        include: { batch: { select: { code: true } } },
        orderBy: { createdAt: "desc" },
      });
      return rows.map((row) => [
        row.title,
        row.audience,
        row.batch?.code ?? "",
        stamp(row.publishedAt),
        stamp(row.expiresAt),
        row.isPublic ? "yes" : "no",
        row.authorName ?? "",
      ]);
    },
  },

  sms: {
    permission: "sms.send",
    columns: ["When", "To", "Recipient", "Category", "Status", "Provider id", "Error", "Sent by", "Body"],
    rows: async () => {
      const rows = await prisma.smsMessage.findMany({ orderBy: { createdAt: "desc" }, take: 20000 });
      return rows.map((row) => [
        stamp(row.createdAt),
        row.to,
        row.recipient ?? "",
        row.category,
        row.status,
        row.providerId ?? "",
        row.error ?? "",
        row.sentByName ?? "",
        row.body,
      ]);
    },
  },

  accounts: {
    permission: "access.user.read",
    columns: ["Username", "Name", "Email", "Active", "Must change password", "Failed attempts", "Locked until", "Last sign-in", "Last IP"],
    rows: async () => {
      const rows = await prisma.user.findMany({ orderBy: { username: "asc" } });
      return rows.map((row) => [
        row.username,
        row.fullName,
        row.email ?? "",
        row.isActive ? "yes" : "no",
        row.mustChangePassword ? "yes" : "no",
        row.failedLoginCount,
        stamp(row.lockedUntil),
        stamp(row.lastLoginAt),
        row.lastLoginIp ?? "",
      ]);
    },
  },
};

export async function GET(request: Request, { params }: { params: Promise<{ register: string }> }) {
  const { register } = await params;
  const definition = REGISTERS[register];
  if (!definition) return NextResponse.json({ error: "Unknown register." }, { status: 404 });

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to export." }, { status: 401 });
  if (!can(user, definition.permission)) {
    return NextResponse.json({ error: "You do not have permission to export this register." }, { status: 403 });
  }

  const url = new URL(request.url);
  const rows = await definition.rows(url.searchParams, user);
  const csv = toCsv(definition.columns, rows);

  // The export itself is a read of sensitive data, so it is recorded in the trail.
  await prisma.auditLog
    .create({
      data: {
        actorId: user.id,
        actorName: user.fullName,
        capability: definition.permission,
        action: "EXPORT",
        entityType: "Register",
        entityId: register,
        summary: `${user.fullName} exported ${rows.length} row(s) from the ${register} register`,
      },
    })
    .catch(() => undefined);

  return csvResponse(register, csv);
}
