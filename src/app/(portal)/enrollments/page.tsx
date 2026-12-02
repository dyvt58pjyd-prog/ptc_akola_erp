import Link from "next/link";
import Image from "next/image";
import { ClipboardCheck, UserRound } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import EnrollmentApproveForm, { type ApproveBatch } from "@/components/EnrollmentApproveForm";
import RecordAction from "@/components/RecordAction";
import { rejectEnrollment } from "@/app/actions/enrollment";
import { formatDate, formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function EnrollmentsPage() {
  await requirePermission("trainee.create");

  const [pending, decided, batches] = await Promise.all([
    prisma.enrollment.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      include: { preferredBatch: { select: { code: true, number: true } } },
    }),
    prisma.enrollment.findMany({
      where: { status: { not: "PENDING" } },
      orderBy: { decidedAt: "desc" },
      take: 15,
      include: { preferredBatch: { select: { code: true, number: true } } },
    }),
    prisma.batch.findMany({
      where: { status: "ACTIVE" },
      orderBy: { code: "asc" },
      include: {
        _count: { select: { trainees: true } },
        squads: { orderBy: { name: "asc" }, select: { id: true, name: true } },
      },
    }),
  ]);

  const approveBatches: ApproveBatch[] = batches.map((batch) => ({
    id: batch.id,
    code: batch.code,
    number: batch.number,
    used: batch._count.trainees,
    capacity: batch.capacity,
    squads: batch.squads,
  }));

  const thisMonth = decided.filter(
    (row) => row.decidedAt && row.decidedAt.getMonth() === new Date().getMonth()
  );
  const approved = decided.filter((row) => row.status === "APPROVED").length;

  return (
    <div>
      <PageHeader
        kicker="Module A · Admissions"
        title="Enrolment applications"
        description="Every cadet joins through the public enrolment form, which also creates the batch-chest sign-in. Admit applicants here; the Principal and Vice Principal can open any cadet profile directly."
        actions={
          <Link href="/enroll" className="btn btn-outline btn-sm" target="_blank">
            Open public form
          </Link>
        }
      />

      <div className="stat-grid">
        <Stat label="Awaiting review" value={pending.length} hint="Oldest first" tone={pending.length > 0 ? "warn" : "good"} icon={<ClipboardCheck size={17} />} />
        <Stat label="Decided recently" value={thisMonth.length} hint="In the current month" />
        <Stat label="Admitted" value={approved} hint="From reviewed applications" tone="good" icon={<UserRound size={17} />} />
      </div>

      {pending.length === 0 ? (
        <section className="card">
          <p className="muted small roomy">No applications are waiting. New submissions appear here immediately.</p>
        </section>
      ) : (
        <div className="enroll-review">
          {pending.map((application) => (
            <section className="card" key={application.id}>
              <div className="card-head">
                <div>
                  <span className="kicker">{application.reference}</span>
                  <h2>{application.fullName}</h2>
                  <p className="muted small">
                    Chest {application.chestNo} · {application.gender ?? "—"} · DOB {formatDate(application.dateOfBirth)} ·{" "}
                    {application.district ?? "—"}
                    {application.preferredBatch
                      ? ` · ${application.preferredBatch.number ? `batch ${application.preferredBatch.number}` : application.preferredBatch.code}`
                      : ""}
                    {application.username ? ` · sign-in ${application.username}` : ""}
                  </p>
                </div>
                <span className="badge badge-gold">PENDING</span>
              </div>

              <div className="enroll-review-body">
                {application.photoUrl ? (
                  <Image
                    src={application.photoUrl}
                    alt={`Photograph of ${application.fullName}`}
                    width={96}
                    height={120}
                    className="enroll-photo-thumb"
                    unoptimized
                  />
                ) : (
                  <div className="enroll-photo-thumb placeholder">No photo</div>
                )}

                <dl className="profile-grid" style={{ flex: 1 }}>
                  <div>
                    <dt>Mobile</dt>
                    <dd>{application.mobile}</dd>
                  </div>
                  <div>
                    <dt>WhatsApp</dt>
                    <dd>{application.whatsapp ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Unit</dt>
                    <dd>{application.unit ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Education</dt>
                    <dd>{application.education ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Height / weight</dt>
                    <dd>
                      {application.heightCm ?? "—"} cm / {application.weightKg ?? "—"} kg
                    </dd>
                  </div>
                  <div>
                    <dt>Blood group</dt>
                    <dd>{application.bloodGroup ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Category</dt>
                    <dd>
                      {application.category ?? "—"} · {application.caste ?? "caste not given"}
                    </dd>
                  </div>
                  <div>
                    <dt>Appointment</dt>
                    <dd>
                      {application.appointmentCategory ?? "—"} / {application.appointmentType ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>Address</dt>
                    <dd className="small">
                      {[application.address, application.taluka, application.district, application.pincode]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>Submitted</dt>
                    <dd>{formatDateTime(application.createdAt)}</dd>
                  </div>
                </dl>
              </div>

              <div className="enroll-actions">
                <EnrollmentApproveForm
                  enrollmentId={application.id}
                  batches={approveBatches}
                  defaultBatchId={application.preferredBatchId}
                  suggestedSquad={application.squadName}
                />

                <RecordAction
                  action={rejectEnrollment}
                  fields={{ id: application.id }}
                  label="Reject application"
                  variant="outline"
                  withNote
                  noteRequired
                  noteLabel="Reason for rejection"
                  confirmText="Reject this enrolment application?"
                />
              </div>
            </section>
          ))}
        </div>
      )}

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Recent decisions</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Applicant</th>
                <th>Status</th>
                <th>Decision</th>
                <th>Decided by</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {decided.length === 0 ? (
                <EmptyRow colSpan={6} message="No applications have been decided yet." />
              ) : (
                decided.map((application) => (
                  <tr key={application.id}>
                    <td className="nowrap cell-strong">{application.reference}</td>
                    <td>
                      <span className="cell-strong">{application.fullName}</span>
                      <span className="cell-sub">
                        {application.mobile} · chest {application.chestNo}
                        {application.username ? ` · ${application.username}` : ""}
                      </span>
                      {application.traineeId && (
                        <Link
                          href={`/trainees/${application.traineeId}`}
                          className="btn btn-outline btn-sm"
                          style={{ marginTop: "0.35rem" }}
                        >
                          Open cadet profile
                        </Link>
                      )}
                    </td>
                    <td>
                      <span className={application.status === "APPROVED" ? "badge badge-green" : "badge badge-red"}>
                        {application.status}
                      </span>
                    </td>
                    <td className="small" style={{ maxWidth: 340 }}>
                      {application.decisionNote ?? "—"}
                    </td>
                    <td className="small">{application.decidedByName ?? "—"}</td>
                    <td className="nowrap small">{formatDateTime(application.decidedAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
