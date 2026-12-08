import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission, can, isCommandAuthority } from "@/lib/auth";
import { EmptyRow, FilterBar, PageHeader, Pagination, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import { applyLeave, decideLeave } from "@/app/actions/leave";
import { formatDate } from "@/lib/format";

const PAGE_SIZE = 12;
const TYPES = ["CASUAL", "MEDICAL", "SPECIAL"];
const STATUSES = ["PENDING", "APPROVED", "REJECTED"];

export type LeaveView = "cadets" | "staff";

/**
 * Cadet leave and staff leave are two separate registers. They share the same
 * table and decision trail, but a cadet application never appears in the staff
 * register (or the reverse), and each register only offers its own applicants.
 */
export default async function LeaveRegister({
  view,
  params,
}: {
  view: LeaveView;
  params: { status?: string; type?: string; page?: string };
}) {
  const user = await requirePermission("leave.read");
  const isCadet = view === "cadets";
  const applicantType = isCadet ? "TRAINEE" : "STAFF";
  const basePath = isCadet ? "/leave" : "/leave/staff";
  // Cadet leave is sanctioned by the command authority; staff leave stays with
  // whichever section holds the approval capability.
  const commandAuthority = isCommandAuthority(user);

  const status = STATUSES.includes(params.status ?? "") ? (params.status as string) : undefined;
  const type = TYPES.includes(params.type ?? "") ? (params.type as string) : undefined;
  const page = Math.max(1, Number(params.page) || 1);

  const where = {
    applicantType,
    ...(status ? { status } : {}),
    ...(type ? { leaveType: type } : {}),
  };

  const [total, applications, counts, people, cadetPending, staffPending] = await Promise.all([
    prisma.leaveApplication.count({ where }),
    prisma.leaveApplication.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        trainee: { select: { fullName: true, admissionNo: true, chestNo: true, batch: { select: { code: true } } } },
        staff: { select: { fullName: true, employeeCode: true } },
      },
    }),
    prisma.leaveApplication.groupBy({
      by: ["status"],
      where: { applicantType },
      _count: { _all: true },
    }),
    isCadet
      ? prisma.trainee.findMany({
          where: { status: "IN_TRAINING" },
          orderBy: [{ batchId: "asc" }, { chestNo: "asc" }],
          take: 300,
          select: { id: true, fullName: true, admissionNo: true, chestNo: true, batch: { select: { code: true } } },
        })
      : prisma.staff.findMany({
          where: { status: "ACTIVE" },
          orderBy: { employeeCode: "asc" },
          select: { id: true, fullName: true, employeeCode: true },
        }),
    prisma.leaveApplication.count({ where: { applicantType: "TRAINEE", status: "PENDING" } }),
    prisma.leaveApplication.count({ where: { applicantType: "STAFF", status: "PENDING" } }),
  ]);

  const countFor = (value: string) => counts.find((row) => row.status === value)?._count._all ?? 0;

  return (
    <div>
      <PageHeader
        kicker={isCadet ? "Module G · Cadet leave" : "Module G · Staff leave"}
        title={isCadet ? "Cadet leave register" : "Staff leave register"}
        description={
          isCadet
            ? "Leave for cadets only. Applications are sanctioned by the Principal or Vice Principal; approving one writes the attendance register for every day of the period."
            : "Leave for staff members only, kept apart from the cadet register. Decisions are audited and never touch the cadet attendance register."
        }
      />

      <nav className="tabs" aria-label="Leave register">
        <Link href="/leave" className={`tab ${isCadet ? "active" : ""}`}>
          Cadet leave ({cadetPending})
        </Link>
        <Link href="/leave/staff" className={`tab ${!isCadet ? "active" : ""}`}>
          Staff leave ({staffPending})
        </Link>
      </nav>

      <div className="stat-grid">
        <Stat label="Pending" value={countFor("PENDING")} hint="Awaiting a decision" tone={countFor("PENDING") > 0 ? "warn" : "good"} />
        <Stat label="Approved" value={countFor("APPROVED")} hint="All time" tone="good" />
        <Stat label="Rejected" value={countFor("REJECTED")} hint="All time" tone="bad" />
        <Stat
          label={isCadet ? "Cadets on strength" : "Staff on strength"}
          value={people.length}
          hint={isCadet ? "In training" : "Active employees"}
        />
      </div>

      {can(user, "leave.apply") && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>{isCadet ? "New cadet application" : "New staff application"}</h2>
          <ActionForm action={applyLeave} submitLabel="Submit application">
            <div className="field">
              <label>
                {isCadet ? "Cadet" : "Staff member"} <span className="req">*</span>
              </label>
              <select name="person" className="select" required defaultValue="">
                <option value="" disabled>
                  {isCadet ? "Select a cadet" : "Select a staff member"}
                </option>
                {isCadet
                  ? people.map((person) => {
                      const trainee = person as {
                        id: string;
                        fullName: string;
                        chestNo: string;
                        batch: { code: string } | null;
                      };
                      return (
                        <option key={trainee.id} value={`TRAINEE:${trainee.id}`}>
                          Chest {trainee.chestNo} · {trainee.batch?.code ?? "—"} — {trainee.fullName}
                        </option>
                      );
                    })
                  : people.map((person) => {
                      const member = person as { id: string; fullName: string; employeeCode: string };
                      return (
                        <option key={member.id} value={`STAFF:${member.id}`}>
                          {member.fullName} — {member.employeeCode}
                        </option>
                      );
                    })}
              </select>
            </div>
            <div className="row-3">
              <div className="field">
                <label>
                  Leave type <span className="req">*</span>
                </label>
                <select name="leaveType" className="select" required defaultValue="CASUAL">
                  {TYPES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>
                  From <span className="req">*</span>
                </label>
                <input name="fromDate" type="date" className="input" required />
              </div>
              <div className="field">
                <label>
                  To <span className="req">*</span>
                </label>
                <input name="toDate" type="date" className="input" required />
              </div>
            </div>
            <div className="field">
              <label>
                Reason <span className="req">*</span>
              </label>
              <input name="reason" className="input" required minLength={5} placeholder="Brief reason for the record" />
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <FilterBar
          action={basePath}
          exportRegister="leave"
          placeholder="Filter using the lists below"
          selects={[
            { name: "status", label: "All statuses", value: status, options: STATUSES.map((value) => ({ value, label: value })) },
            { name: "type", label: "All leave types", value: type, options: TYPES.map((value) => ({ value, label: value })) },
          ]}
        />

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>{isCadet ? "Cadet" : "Staff member"}</th>
                <th>Type</th>
                <th>Period</th>
                <th>Days</th>
                <th>Reason</th>
                <th>Status</th>
                {can(user, "leave.approve") && <th className="right">Decision</th>}
              </tr>
            </thead>
            <tbody>
              {applications.length === 0 ? (
                <EmptyRow colSpan={7} message={`No ${isCadet ? "cadet" : "staff"} leave applications match this filter.`} />
              ) : (
                applications.map((application) => (
                  <tr key={application.id}>
                    <td>
                      <span className="cell-strong">{application.trainee?.fullName ?? application.staff?.fullName ?? "—"}</span>
                      <span className="cell-sub">
                        {application.trainee
                          ? `Chest ${application.trainee.chestNo} · ${application.trainee.batch?.code ?? "—"} · ${application.trainee.admissionNo}`
                          : application.staff?.employeeCode}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-navy">{application.leaveType}</span>
                    </td>
                    <td className="nowrap">
                      {formatDate(application.fromDate)} – {formatDate(application.toDate)}
                    </td>
                    <td>{application.days}</td>
                    <td style={{ maxWidth: 240 }} className="small">
                      {application.reason}
                    </td>
                    <td>
                      <span
                        className={
                          application.status === "APPROVED"
                            ? "badge badge-green"
                            : application.status === "REJECTED"
                              ? "badge badge-red"
                              : "badge badge-gold"
                        }
                      >
                        {application.status}
                      </span>
                      {application.decidedByName && <span className="cell-sub">by {application.decidedByName}</span>}
                    </td>
                    {can(user, "leave.approve") && (
                      <td className="right">
                        {application.applicantType === "TRAINEE" && !commandAuthority ? (
                          <span className="tiny muted">Sanctioned by the Principal / Vice Principal</span>
                        ) : application.status === "PENDING" ? (
                          <div className="inline" style={{ justifyContent: "flex-end" }}>
                            <RecordAction
                              action={decideLeave}
                              fields={{ id: application.id, decision: "APPROVED" }}
                              label="Approve"
                              variant="primary"
                              withNote
                              noteLabel="Approval remark (optional)"
                            />
                            <RecordAction
                              action={decideLeave}
                              fields={{ id: application.id, decision: "REJECTED" }}
                              label="Reject"
                              withNote
                              noteRequired
                              noteLabel="Rejection reason"
                            />
                          </div>
                        ) : (
                          <span className="tiny muted">{application.decisionNote ?? "Decided"}</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination basePath={basePath} page={page} pageSize={PAGE_SIZE} total={total} params={{ status, type }} />
      </section>
    </div>
  );
}
