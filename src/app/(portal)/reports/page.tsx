import Link from "next/link";
import { Download } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canAny, can, requireUser, visibleBatchIds } from "@/lib/auth";
import { PageHeader, Stat } from "@/components/ui";
import { daysBetween, formatDate, formatINR, parseDate, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * Cross-register reporting: the periodic return an office actually files.
 *
 * Everything is aggregated on the server over a chosen date range and scoped to
 * the batches the signed-in account may see, so an instructor's report covers
 * their own batches and the Principal's covers the centre.
 */

const DOWNLOADS = [
  { register: "trainees", label: "Cadet register", permission: "trainee.read", dated: false },
  { register: "enrolments", label: "Enrolment applications", permission: "trainee.create", dated: false },
  { register: "staff", label: "Staff register", permission: "staff.read", dated: false },
  { register: "attendance", label: "Attendance", permission: "attendance.read", dated: true },
  { register: "leave", label: "Leave applications", permission: "leave.read", dated: true },
  { register: "outpasses", label: "Gate passes", permission: "outpass.read", dated: true },
  { register: "exams", label: "Examination summary", permission: "exam.read", dated: false },
  { register: "finance", label: "Vouchers & budget", permission: "finance.read", dated: true },
  { register: "stores", label: "Stock movement", permission: "stores.read", dated: true },
  { register: "vehicles", label: "Vehicles", permission: "vehicle.read", dated: false },
  { register: "hostel", label: "Hostel allocation", permission: "hostel.read", dated: false },
  { register: "notices", label: "Announcements", permission: "notice.read", dated: false },
  { register: "sms", label: "SMS outbox", permission: "sms.send", dated: false },
  { register: "audit", label: "Audit trail", permission: "audit.read", dated: true },
  { register: "accounts", label: "Accounts", permission: "access.user.read", dated: false },
];

function defaultFrom() {
  return new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
}

function Spread({ rows }: { rows: { label: string; value: number; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <div className="spread">
      {rows.length === 0 && <p className="muted small">No data in this period.</p>}
      {rows.map((row) => (
        <div className="spread-row" key={row.label}>
          <span className="spread-label" title={row.label}>
            {row.label}
          </span>
          <span className="spread-track">
            <span className="spread-fill" style={{ width: `${Math.round((row.value / max) * 100)}%` }} />
          </span>
          <span className="spread-value">
            {row.value}
            {row.note ? <em> {row.note}</em> : null}
          </span>
        </div>
      ))}
    </div>
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; batch?: string }>;
}) {
  const params = await searchParams;
  const user = await requireUser();

  const from = parseDate(params.from ?? "") ?? parseDate(defaultFrom())!;
  const to = parseDate(params.to ?? "") ?? parseDate(new Date().toISOString().slice(0, 10))!;
  const batchId = params.batch || undefined;
  const scope = await visibleBatchIds(user);
  const batchWhere = batchId ? { batchId } : scope ? { batchId: { in: scope } } : {};

  const batches = await prisma.batch.findMany({
    where: scope ? { id: { in: scope } } : {},
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true, capacity: true, status: true },
  });

  const [strength, attendance, assessments, leaveCounts, expenses, passes, beds, occupied, admissions] =
    await Promise.all([
      can(user, "trainee.read")
        ? prisma.trainee.groupBy({ by: ["batchId"], where: { status: "IN_TRAINING", ...batchWhere }, _count: { _all: true } })
        : Promise.resolve([] as { batchId: string | null; _count: { _all: number } }[]),
      can(user, "attendance.read")
        ? prisma.attendanceRecord.groupBy({
            by: ["status"],
            where: { date: { gte: from, lte: to }, ...(batchId || scope ? { trainee: batchWhere } : {}) },
            _count: { _all: true },
          })
        : Promise.resolve([] as { status: string; _count: { _all: number } }[]),
      can(user, "exam.read")
        ? prisma.assessment.findMany({
            where: { date: { gte: from, lte: to }, ...(batchId || scope ? { batch: { id: batchId ?? { in: scope ?? [] } } } : {}) },
            include: {
              batch: { select: { code: true } },
              marks: { select: { marks: true, absent: true } },
            },
            orderBy: { date: "desc" },
            take: 40,
          })
        : Promise.resolve([] as never[]),
      can(user, "leave.read")
        ? prisma.leaveApplication.groupBy({
            by: ["status"],
            where: { createdAt: { gte: from, lte: to } },
            _count: { _all: true },
          })
        : Promise.resolve([] as { status: string; _count: { _all: number } }[]),
      can(user, "finance.read")
        ? prisma.expense.findMany({
            where: { expenseDate: { gte: from, lte: to } },
            include: { head: { select: { code: true, name: true, allocatedPaise: true } } },
            take: 5000,
          })
        : Promise.resolve([] as never[]),
      can(user, "outpass.read")
        ? prisma.gatePass.groupBy({
            by: ["status"],
            where: { issuedAt: { gte: from, lte: to } },
            _count: { _all: true },
          })
        : Promise.resolve([] as { status: string; _count: { _all: number } }[]),
      can(user, "hostel.read") ? prisma.bed.count() : Promise.resolve(0),
      can(user, "hostel.read")
        ? prisma.hostelAllocation.count({ where: { vacatedAt: null } })
        : Promise.resolve(0),
      can(user, "trainee.create")
        ? prisma.enrollment.count({ where: { status: "PENDING" } })
        : Promise.resolve(0),
    ]);

  const batchCode = new Map(batches.map((batch) => [batch.id, batch.code]));
  const strengthRows = strength
    .filter((row) => row.batchId)
    .map((row) => ({ label: batchCode.get(row.batchId!) ?? "—", value: row._count._all }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const attendanceTotal = attendance.reduce((sum, row) => sum + row._count._all, 0);
  const present = attendance
    .filter((row) => row.status === "PRESENT" || row.status === "OD")
    .reduce((sum, row) => sum + row._count._all, 0);
  const attendanceRate = attendanceTotal > 0 ? Math.round((present / attendanceTotal) * 100) : 0;

  const attendanceRows = attendance
    .map((row) => ({ label: row.status, value: row._count._all }))
    .sort((a, b) => b.value - a.value);

  const leaveRows = leaveCounts.map((row) => ({ label: row.status, value: row._count._all }));
  const passRows = passes.map((row) => ({ label: row.status, value: row._count._all }));

  // Head-wise utilisation: sanctioned against committed for the period.
  const byHead = new Map<string, { label: string; allocated: number; spent: number }>();
  for (const expense of expenses as { amountPaise: number; status: string; head: { code: string; name: string; allocatedPaise: number } }[]) {
    const entry = byHead.get(expense.head.code) ?? {
      label: `${expense.head.code} ${expense.head.name}`,
      allocated: expense.head.allocatedPaise,
      spent: 0,
    };
    if (expense.status === "APPROVED" || expense.status === "PAID") entry.spent += expense.amountPaise;
    byHead.set(expense.head.code, entry);
  }
  const headRows = [...byHead.values()]
    .map((row) => ({
      label: row.label,
      value: Math.round(row.spent / 100),
      note: row.allocated > 0 ? `of ${formatINR(row.allocated)}` : undefined,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 12);

  const examRows = (assessments as {
    id: string;
    title: string;
    batch: { code: string };
    maxMarks: number;
    passMarks: number;
    marks: { marks: number | null; absent: boolean }[];
  }[]).map((assessment) => {
    const entered = assessment.marks.filter((mark) => mark.marks !== null);
    const passed = entered.filter((mark) => (mark.marks ?? 0) >= assessment.passMarks).length;
    return {
      id: assessment.id,
      title: assessment.title,
      batch: assessment.batch.code,
      entered: entered.length,
      passRate: entered.length ? Math.round((passed / entered.length) * 100) : 0,
    };
  });

  const period = `${formatDate(from)} – ${formatDate(to)} (${daysBetween(from, to)} days)`;
  const showNothing = !canAny(user, [
    "trainee.read",
    "attendance.read",
    "exam.read",
    "finance.read",
    "leave.read",
    "hostel.read",
    "outpass.read",
  ]);

  return (
    <div>
      <PageHeader
        kicker="Module A · Oversight"
        title="Reports"
        description="Period returns built from the registers themselves: strength, attendance, results, leave, gate passes and budget utilisation for the selected dates."
        actions={
          <Link href="/dashboard" className="btn btn-outline btn-sm">
            Command centre
          </Link>
        }
      />

      <form method="get" action="/reports" className="filter-bar">
        <label className="tiny muted" htmlFor="from">
          From
        </label>
        <input id="from" type="date" name="from" className="input" defaultValue={toDateInput(from)} />
        <label className="tiny muted" htmlFor="to">
          To
        </label>
        <input id="to" type="date" name="to" className="input" defaultValue={toDateInput(to)} />
        <select name="batch" className="select" defaultValue={batchId ?? ""}>
          <option value="">All batches</option>
          {batches.map((batch) => (
            <option key={batch.id} value={batch.id}>
              {batch.code}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-outline btn-sm">
          Apply
        </button>
      </form>

      <p className="tiny muted" style={{ marginBottom: "0.8rem" }}>
        {period}
      </p>

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.4rem" }}>Download a register</h2>
        <p className="muted small" style={{ marginBottom: "0.7rem" }}>
          Every export mirrors the register behind the same capability, opens in Excel, and is recorded in
          the audit trail.
        </p>
        <div className="inline" style={{ flexWrap: "wrap", gap: "0.45rem" }}>
          {DOWNLOADS.filter((entry) => can(user, entry.permission)).map((entry) => (
            <a
              key={entry.register}
              href={`/api/export/${entry.register}${entry.dated ? `?from=${toDateInput(from)}&to=${toDateInput(to)}` : ""}`}
              className="btn btn-outline btn-sm"
            >
              <Download size={13} /> {entry.label}
            </a>
          ))}
        </div>
      </section>

      {showNothing && (
        <div className="alert alert-info">Your account does not hold a read capability for any register this report covers.</div>
      )}

      <div className="grid-2" style={{ alignItems: "start" }}>
        {can(user, "trainee.read") && (
          <section className="card">
            <h2 style={{ marginBottom: "0.6rem" }}>Strength by batch</h2>
            <Spread rows={strengthRows} />
          </section>
        )}

        {can(user, "attendance.read") && (
          <section className="card">
            <h2 style={{ marginBottom: "0.6rem" }}>Attendance in the period</h2>
            <div className="inline" style={{ marginBottom: "0.7rem" }}>
              <Stat label="Attendance rate" value={`${attendanceRate}%`} hint={`${present} of ${attendanceTotal} sessions`} tone={attendanceRate >= 85 ? "good" : attendanceRate >= 70 ? "warn" : "bad"} />
            </div>
            <Spread rows={attendanceRows} />
          </section>
        )}

        {can(user, "exam.read") && (
          <section className="card">
            <h2 style={{ marginBottom: "0.6rem" }}>Examination results</h2>
            {examRows.length === 0 ? (
              <p className="muted small">No assessments in this period.</p>
            ) : (
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Assessment</th>
                      <th>Batch</th>
                      <th className="right">Marks</th>
                      <th className="right">Pass rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {examRows.map((row) => (
                      <tr key={row.id}>
                        <td>{row.title}</td>
                        <td>{row.batch}</td>
                        <td className="right">{row.entered}</td>
                        <td className="right">
                          <span className={`badge ${row.passRate >= 80 ? "badge-green" : row.passRate >= 60 ? "badge-gold" : "badge-red"}`}>
                            {row.passRate}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {can(user, "finance.read") && (
          <section className="card">
            <h2 style={{ marginBottom: "0.6rem" }}>Budget utilisation (₹ spent)</h2>
            <Spread rows={headRows} />
          </section>
        )}

        {can(user, "leave.read") && (
          <section className="card">
            <h2 style={{ marginBottom: "0.6rem" }}>Leave applications</h2>
            <Spread rows={leaveRows} />
          </section>
        )}

        {can(user, "outpass.read") && (
          <section className="card">
            <h2 style={{ marginBottom: "0.6rem" }}>Gate passes issued</h2>
            <Spread rows={passRows} />
          </section>
        )}

        {can(user, "hostel.read") && (
          <section className="card">
            <h2 style={{ marginBottom: "0.6rem" }}>Hostel occupancy</h2>
            <p className="small">
              <strong>{occupied}</strong> of <strong>{beds}</strong> beds occupied
              {beds > 0 ? ` (${Math.round((occupied / beds) * 100)}%)` : ""}.
            </p>
            <div className="spread" style={{ marginTop: "0.6rem" }}>
              <div className="spread-row">
                <span className="spread-label">Occupied</span>
                <span className="spread-track">
                  <span className="spread-fill" style={{ width: `${beds ? Math.round((occupied / beds) * 100) : 0}%` }} />
                </span>
                <span className="spread-value">{occupied}</span>
              </div>
            </div>
          </section>
        )}

        {can(user, "trainee.create") && (
          <section className="card">
            <h2 style={{ marginBottom: "0.6rem" }}>Admissions</h2>
            <p className="small">
              <strong>{admissions}</strong> enrolment application{admissions === 1 ? "" : "s"} awaiting a decision.{" "}
              <Link href="/enrollments">Open the queue</Link>
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
