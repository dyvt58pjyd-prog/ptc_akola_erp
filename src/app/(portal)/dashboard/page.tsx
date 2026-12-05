import Link from "next/link";
import {
  BadgeCheck,
  BedDouble,
  Boxes,
  CalendarCheck,
  CalendarOff,
  ClipboardCheck,
  Megaphone,
  ShieldAlert,
  Users,
  Wallet,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser, can, isCommandAuthority, visibleBatchIds, PERMISSIONS } from "@/lib/auth";
import { PageHeader, Stat } from "@/components/ui";
import { daysUntil, formatDate, formatDateTime, formatINR, istToday, stockBalance } from "@/lib/format";
import { getLocale, phrase } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const { denied } = await searchParams;
  const user = await requireUser();
  const locale = await getLocale();
  const scope = await visibleBatchIds(user);
  const today = istToday();

  const batchFilter = scope ? { batchId: { in: scope } } : {};

  // Cadet and staff approvals are two separate queues, never one mixed list.
  const canDecideStaffLeave = can(user, "leave.approve");
  const canDecideCadetLeave = canDecideStaffLeave && isCommandAuthority(user);
  const leaveInclude = {
    trainee: { select: { fullName: true, admissionNo: true, chestNo: true, batch: { select: { code: true } } } },
    staff: { select: { fullName: true, employeeCode: true } },
  } as const;

  // Every figure on the command centre is gated by the capability that protects the
  // underlying register: a clerk must not see hostel occupancy, a warden must not see
  // the institution's staff strength, and only approvers see the approval inbox.
  // One parallel batch: each extra sequential round is a full network round-trip.
  const [
    trainees,
    staff,
    leaveCounts,
    todayRecords,
    beds,
    occupied,
    items,
    audit,
    pendingCadets,
    pendingStaff,
    notices,
    pendingExpenses,
    expiringVehicles,
    pendingEnrolments,
  ] = await Promise.all([
    can(user, "trainee.read")
      ? prisma.trainee.count({ where: { status: "IN_TRAINING", ...batchFilter } })
      : Promise.resolve(0),
    can(user, "staff.read") ? prisma.staff.count({ where: { status: "ACTIVE" } }) : Promise.resolve(0),
    canDecideStaffLeave
      ? prisma.leaveApplication.groupBy({
          by: ["applicantType"],
          where: { status: "PENDING" },
          _count: { _all: true },
        })
      : Promise.resolve([] as { applicantType: string; _count: { _all: number } }[]),
    can(user, "attendance.read")
      ? prisma.attendanceRecord.findMany({
          where: { date: today, ...(scope ? { trainee: { batchId: { in: scope } } } : {}) },
          select: { status: true },
        })
      : Promise.resolve([]),
    can(user, "hostel.read") ? prisma.bed.count() : Promise.resolve(0),
    can(user, "hostel.read") ? prisma.hostelAllocation.count({ where: { vacatedAt: null } }) : Promise.resolve(0),
    can(user, "stores.read") ? prisma.item.findMany({ where: { isActive: true }, include: { entries: true } }) : Promise.resolve([]),
    can(user, "audit.read")
      ? prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 7 })
      : Promise.resolve([]),
    canDecideCadetLeave
      ? prisma.leaveApplication.findMany({
          where: { status: "PENDING", applicantType: "TRAINEE" },
          orderBy: { createdAt: "asc" },
          take: 3,
          include: leaveInclude,
        })
      : Promise.resolve([]),
    canDecideStaffLeave
      ? prisma.leaveApplication.findMany({
          where: { status: "PENDING", applicantType: "STAFF" },
          orderBy: { createdAt: "asc" },
          take: 3,
          include: leaveInclude,
        })
      : Promise.resolve([]),
    can(user, "notice.read")
      ? prisma.announcement.findMany({
          where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
          orderBy: { publishedAt: "desc" },
          take: 4,
          select: { id: true, title: true, body: true, publishedAt: true },
        })
      : Promise.resolve([]),
    can(user, "finance.approve")
      ? prisma.expense.findMany({ where: { status: "PENDING" }, take: 20 })
      : Promise.resolve([]),
    can(user, "vehicle.read")
      ? prisma.vehicle.findMany({ select: { id: true, registration: true, insuranceExpiry: true, fitnessExpiry: true } })
      : Promise.resolve([]),
    can(user, "trainee.create")
      ? prisma.enrollment.count({ where: { status: "PENDING" } })
      : Promise.resolve(0),
  ]);

  const pendingCadetCount = canDecideCadetLeave
    ? leaveCounts.find((row) => row.applicantType === "TRAINEE")?._count._all ?? 0
    : 0;
  const pendingStaffCount = canDecideStaffLeave
    ? leaveCounts.find((row) => row.applicantType === "STAFF")?._count._all ?? 0
    : 0;
  const pendingLeaves = pendingCadetCount + pendingStaffCount;

  const pendingExpenseValue = pendingExpenses.reduce((total, expense) => total + expense.amountPaise, 0);
  const documentAlerts = expiringVehicles.filter((vehicle) => {
    const insurance = daysUntil(vehicle.insuranceExpiry);
    const fitness = daysUntil(vehicle.fitnessExpiry);
    return (insurance !== null && insurance <= 30) || (fitness !== null && fitness <= 30);
  });

  const withBalance = items.map((item) => ({ ...item, balance: stockBalance(item.entries) }));
  const lowStock = withBalance.filter((item) => item.balance <= item.minQty).sort((a, b) => a.balance - b.balance);
  const present = todayRecords.filter((record) => record.status === "PRESENT" || record.status === "OD").length;
  const rate = todayRecords.length > 0 ? Math.round((present / todayRecords.length) * 100) : 0;
  const occupancy = beds > 0 ? Math.round((occupied / beds) * 100) : 0;

  // Data-driven, not role-name-driven: a tile appears because the account holds the
  // capability to do that work, so new roles get the right dashboard without edits.
  const workTiles = [
    { permission: "leave.approve", label: "Leave approvals", href: "/leave", hint: "Applications awaiting a decision" },
    { permission: "finance.approve", label: "Sanction vouchers", href: "/finance", hint: "Approve or mark paid" },
    { permission: "finance.manage", label: "Record expenditure", href: "/finance", hint: "Enter a voucher against a head" },
    { permission: "trainee.create", label: "Enrolment review", href: "/enrollments", hint: "Admit or reject applications" },
    { permission: "attendance.mark", label: "Mark attendance", href: "/attendance", hint: "Morning and afternoon sessions" },
    { permission: "exam.marks", label: "Enter marks", href: "/exams", hint: "Assessments for your batches" },
    { permission: "fitness.manage", label: "Record fitness", href: "/fitness", hint: "Endurance and strength tests" },
    { permission: "medical.write", label: "Medical entry", href: "/medical", hint: "Examinations and fitness status" },
    { permission: "discipline.write", label: "Disciplinary cases", href: "/discipline", hint: "Open, hear or close a case" },
    { permission: "hostel.allocate", label: "Allocate beds", href: "/hostel", hint: "Occupancy and vacancies" },
    { permission: "mess.manage", label: "Mess menu", href: "/mess", hint: "Plan meals and covers" },
    { permission: "stores.issue", label: "Issue stock", href: "/stores", hint: "Equipment and consumables" },
    { permission: "vehicle.manage", label: "Vehicles and fuel", href: "/vehicles", hint: "Fleet, documents and fill-ups" },
    { permission: "document.manage", label: "Register dak", href: "/documents", hint: "Inward and outward correspondence" },
    { permission: "notice.manage", label: "Publish notice", href: "/notices", hint: "Announcements and public board" },
  ]
    .filter((tile) => can(user, tile.permission))
    .slice(0, 6);

  // Kept local so the two queues share one presentation without mixing their rows.
  type PendingLeave = {
    id: string;
    leaveType: string;
    fromDate: Date;
    toDate: Date;
    days: number;
    trainee: { fullName: string; chestNo: string; batch: { code: string } | null } | null;
    staff: { fullName: string; employeeCode: string } | null;
  };

  const pendingTable = (rows: PendingLeave[], empty: string) =>
    rows.length === 0 ? (
      <p className="muted small roomy">{empty}</p>
    ) : (
      <div className="table-wrap">
        <table className="data compact">
          <thead>
            <tr>
              <th>{phrase(locale, "Applicant")}</th>
              <th>{phrase(locale, "Type")}</th>
              <th>{phrase(locale, "Period")}</th>
              <th>{phrase(locale, "Days")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((application) => (
              <tr key={application.id}>
                <td>
                  <span className="cell-strong">{application.trainee?.fullName ?? application.staff?.fullName ?? "—"}</span>
                  <span className="cell-sub">
                    {application.trainee
                      ? `Chest ${application.trainee.chestNo} · ${application.trainee.batch?.code ?? "—"}`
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <div>
      <PageHeader
        kicker="Command centre"
        title={
          locale === "mr"
            ? `नमस्कार, ${user.fullName.split(" ").slice(-1)[0]}`
            : `Good day, ${user.fullName.split(" ").slice(-1)[0]}`
        }
        description={
          scope === null
            ? "Institution-wide view of strength, attendance, approvals, accommodation and stores."
            : "Your view is limited to the batches assigned to you."
        }
      />

      {denied && (
        <div className="alert alert-error">
          <ShieldAlert size={16} /> Access denied — your account does not hold the <code>{denied}</code> capability.
        </div>
      )}

      <div className="stat-grid">
        {can(user, "trainee.read") && (
          <Stat label="Trainees in training" value={trainees} hint={scope === null ? "All active batches" : `${scope.length} assigned batch(es)`} icon={<Users size={17} />} />
        )}
        {can(user, "staff.read") && (
          <Stat label="Active staff" value={staff} hint="Serving officers and instructors" icon={<BadgeCheck size={17} />} tone="good" />
        )}
        {can(user, "leave.approve") && (
          <Stat
            label="Leave to decide"
            value={pendingLeaves}
            hint={`${pendingCadetCount} cadet · ${pendingStaffCount} staff`}
            icon={<CalendarOff size={17} />}
            tone={pendingLeaves > 0 ? "warn" : "navy"}
          />
        )}
        {can(user, "attendance.read") && (
          <Stat label="Attendance today" value={`${rate}%`} hint={`${present} of ${todayRecords.length} sessions present`} icon={<CalendarCheck size={17} />} tone={rate >= 85 ? "good" : rate >= 60 ? "warn" : "bad"} />
        )}
        {can(user, "hostel.read") && (
          <Stat label="Hostel occupancy" value={`${occupancy}%`} hint={`${occupied} of ${beds} beds`} icon={<BedDouble size={17} />} />
        )}
        {can(user, "stores.read") && (
          <Stat label="Below minimum stock" value={lowStock.length} hint="Items needing replenishment" icon={<Boxes size={17} />} tone={lowStock.length > 0 ? "warn" : "good"} />
        )}
        {can(user, "finance.approve") && (
          <Stat label="Vouchers to sanction" value={pendingExpenses.length} hint="Awaiting your approval" icon={<Wallet size={17} />} tone={pendingExpenses.length > 0 ? "warn" : "good"} />
        )}
        {can(user, "trainee.create") && (
          <Stat label="Enrolments to review" value={pendingEnrolments} hint="Public applications" icon={<ClipboardCheck size={17} />} tone={pendingEnrolments > 0 ? "warn" : "good"} />
        )}
      </div>

      {workTiles.length > 0 && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <div className="card-head">
            <div>
              <h2>{phrase(locale, "Your work")}</h2>
              <p className="muted small">
                {phrase(locale, "The tasks this account is authorised to perform — not the whole institution's work.")}
              </p>
            </div>
          </div>
          <div className="work-grid">
            {workTiles.map((tile) => (
              <Link key={tile.label} href={tile.href} className="work-tile">
                <strong>{tile.label}</strong>
                <span>{tile.hint}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <div>
              <h2>{phrase(locale, "Approvals inbox")}</h2>
              <p className="muted small">Cadet and staff applications are listed separately.</p>
            </div>
          </div>

          {canDecideCadetLeave && (
            <>
              <div className="block-head" style={{ marginTop: 0 }}>
                <h3>
                  Cadet leave <span className="badge badge-navy">{pendingCadetCount}</span>
                </h3>
                <Link href="/leave" className="btn btn-outline btn-sm">
                  Cadet register
                </Link>
              </div>
              {pendingTable(pendingCadets, "No cadet applications are waiting for a decision.")}
            </>
          )}

          {canDecideStaffLeave && (
            <>
              <div className="block-head" style={{ marginTop: "1.1rem" }}>
                <h3>
                  Staff leave <span className="badge badge-navy">{pendingStaffCount}</span>
                </h3>
                <Link href="/leave/staff" className="btn btn-outline btn-sm">
                  Staff register
                </Link>
              </div>
              {pendingTable(pendingStaff, "No staff applications are waiting for a decision.")}
            </>
          )}

          {!canDecideCadetLeave && !canDecideStaffLeave && (
            <p className="muted small roomy">{phrase(locale, "No leave applications are waiting for a decision.")}</p>
          )}
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>{phrase(locale, "Access summary")}</h2>
              <p className="muted small">{phrase(locale, "What this account may do.")}</p>
            </div>
            {can(user, "access.user.read") && (
              <Link href="/access" className="btn btn-outline btn-sm" aria-label="Access control">
                {phrase(locale, "Manage")}
              </Link>
            )}
          </div>
          <div className="profile-grid">
            <div>
              <dt>{phrase(locale, "Roles")}</dt>
              <dd>{user.roles.map((role) => role.name).join(", ") || "None"}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Capabilities held")}</dt>
              <dd>{user.permissions.size} of {PERMISSIONS.length}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Batch scope")}</dt>
              <dd>{scope === null ? "All batches" : `${scope.length} assigned`}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Session")}</dt>
              <dd>{user.username}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Last sign-in")}</dt>
              <dd>
                {user.lastLoginAt
                  ? `${new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" }).format(user.lastLoginAt)}${user.lastLoginIp ? ` · ${user.lastLoginIp}` : ""}`
                  : "—"}
              </dd>
            </div>
          </div>

          {lowStock.length > 0 && can(user, "stores.read") && (
            <div className="alert alert-info" style={{ marginTop: "0.8rem", marginBottom: 0 }}>
              <Boxes size={15} /> {lowStock.length} item(s) at or below minimum — {lowStock.slice(0, 2).map((item) => item.name).join(", ")}
              {lowStock.length > 2 ? "…" : ""}
            </div>
          )}
        </section>
      </div>

      {(notices.length > 0 || pendingExpenses.length > 0 || documentAlerts.length > 0 || pendingEnrolments > 0) && (
        <div className="grid-2" style={{ marginTop: "1rem" }}>
          {notices.length > 0 && (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>{phrase(locale, "Announcements")}</h2>
                  <p className="muted small">{phrase(locale, "Latest notices for the centre.")}</p>
                </div>
                <Link href="/notices" className="btn btn-outline btn-sm">
                  {phrase(locale, "All notices")}
                </Link>
              </div>
              <ul className="stack" style={{ listStyle: "none" }}>
                {notices.map((notice) => (
                  <li key={notice.id} style={{ borderBottom: "1px dashed #eef2f7", paddingBottom: "0.5rem" }}>
                    <span className="inline" style={{ justifyContent: "space-between", width: "100%" }}>
                      <strong className="cell-strong">
                        <Megaphone size={13} /> {notice.title}
                      </strong>
                      <span className="tiny muted nowrap">{formatDate(notice.publishedAt)}</span>
                    </span>
                    <span className="small muted" style={{ display: "block", marginTop: "0.15rem" }}>
                      {notice.body.length > 120 ? `${notice.body.slice(0, 120)}…` : notice.body}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(pendingExpenses.length > 0 || documentAlerts.length > 0 || pendingEnrolments > 0) && (
            <section className="card">
              <div className="card-head">
                <div>
                  <h2>{phrase(locale, "Service alerts")}</h2>
                  <p className="muted small">{phrase(locale, "Items that need a decision or renewal.")}</p>
                </div>
              </div>
              {pendingEnrolments > 0 && (
                <div className="alert alert-info">
                  <ClipboardCheck size={15} /> {pendingEnrolments} enrolment application(s) awaiting review
                </div>
              )}
              {pendingExpenses.length > 0 && (
                <div className="alert alert-info">
                  <Wallet size={15} /> {pendingExpenses.length} voucher(s) awaiting approval — {formatINR(pendingExpenseValue)}
                </div>
              )}
              {documentAlerts.length > 0 && (
                <div className="alert alert-error">
                  <ShieldAlert size={15} /> {documentAlerts.length} vehicle document(s) expiring within 30 days —{" "}
                  {documentAlerts.slice(0, 3).map((vehicle) => vehicle.registration).join(", ")}
                </div>
              )}
              <p className="tiny muted" style={{ marginTop: "0.2rem" }}>
                {pendingEnrolments > 0 && (
                  <Link href="/enrollments" className="btn btn-outline btn-sm" style={{ marginRight: "0.4rem" }}>
                    Review applications
                  </Link>
                )}
                {pendingExpenses.length > 0 && (
                  <Link href="/finance" className="btn btn-outline btn-sm" style={{ marginRight: "0.4rem" }}>
                    Finance register
                  </Link>
                )}
                {documentAlerts.length > 0 && (
                  <Link href="/vehicles" className="btn btn-outline btn-sm">
                    Vehicle register
                  </Link>
                )}
              </p>
            </section>
          )}
        </div>
      )}

      {can(user, "audit.read") && (
        <section className="card" style={{ marginTop: "1rem" }}>
          <div className="card-head">
            <div>
              <h2>{phrase(locale, "Recent activity")}</h2>
              <p className="muted small">{phrase(locale, "Newest first, from the append-only audit trail.")}</p>
            </div>
            <Link href="/audit" className="btn btn-outline btn-sm">
              {phrase(locale, "Full trail")}
            </Link>
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>{phrase(locale, "When")}</th>
                  <th>{phrase(locale, "Actor")}</th>
                  <th>{phrase(locale, "Action")}</th>
                  <th>{phrase(locale, "Summary")}</th>
                </tr>
              </thead>
              <tbody>
                {audit.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty">
                      {phrase(locale, "No activity recorded yet.")}
                    </td>
                  </tr>
                ) : (
                  audit.map((entry) => (
                    <tr key={entry.id}>
                      <td className="nowrap tiny">{formatDateTime(entry.createdAt)}</td>
                      <td>{entry.actorName ?? "system"}</td>
                      <td>
                        <span className="badge badge-grey">{entry.action}</span>
                      </td>
                      <td>{entry.summary ?? `${entry.action} ${entry.entityType}`}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
