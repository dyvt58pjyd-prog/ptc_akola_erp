import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, BedDouble, CalendarCheck, CalendarOff, Printer } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can, visibleBatchIds } from "@/lib/auth";
import { PageHeader, Stat } from "@/components/ui";
import RecordAction from "@/components/RecordAction";
import ActionForm from "@/components/ActionForm";
import Attachments from "@/components/Attachments";
import { setTraineeStatus } from "@/app/actions/people";
import { provisionTraineeLogin, resetTraineeLogin } from "@/app/actions/self";
import { formatDate, formatDateTime, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function TraineeRecord({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePermission("trainee.read");
  const scope = await visibleBatchIds(user);

  const trainee = await prisma.trainee.findUnique({
    where: { id },
    include: {
      batch: { select: { id: true, code: true, number: true, name: true } },
      squad: { select: { name: true } },
      user: { select: { username: true, isActive: true, lastLoginAt: true } },
      allocations: {
        where: { vacatedAt: null },
        include: { bed: { include: { room: { include: { block: true } } } } },
        take: 1,
      },
      leaves: { orderBy: { createdAt: "desc" }, take: 6 },
      attendance: { orderBy: { date: "desc" }, take: 200 },
    },
  });

  if (!trainee) notFound();
  if (scope !== null && (!trainee.batchId || !scope.includes(trainee.batchId))) notFound();

  const sessions = trainee.attendance.length;
  const present = trainee.attendance.filter((record) => record.status === "PRESENT" || record.status === "OD").length;
  const leaveDays = trainee.attendance.filter((record) => record.status === "LEAVE").length;
  const absent = trainee.attendance.filter((record) => record.status === "ABSENT").length;
  const rate = sessions > 0 ? Math.round((present / sessions) * 100) : 0;
  const bed = trainee.allocations[0];

  return (
    <div>
      <Link href="/trainees" className="btn btn-outline btn-sm" style={{ marginBottom: "0.8rem" }}>
        <ArrowLeft size={13} /> Trainee register
      </Link>

      <PageHeader
        kicker={`Chest no. ${trainee.chestNo} · ${trainee.admissionNo}`}
        title={trainee.fullName}
        description={`${trainee.batch ? `${trainee.batch.code} — ${trainee.batch.name}` : "No batch allocated"}${
          trainee.squad ? ` · Squad ${trainee.squad.name}` : ""
        }`}
        actions={
          <>
            <Link href={`/trainees/${trainee.id}/print`} className="btn btn-outline btn-sm">
              <Printer size={13} /> Print full record
            </Link>
            <span
              className={
                trainee.status === "IN_TRAINING" ? "badge badge-green" : trainee.status === "COMPLETED" ? "badge badge-navy" : "badge badge-grey"
              }
            >
              {trainee.status.replace("_", " ")}
            </span>
          </>
        }
      />

      <div className="stat-grid">
        <Stat label="Attendance" value={`${rate}%`} hint={`${present} of ${sessions} sessions`} tone={rate >= 85 ? "good" : rate >= 60 ? "warn" : "bad"} icon={<CalendarCheck size={17} />} />
        <Stat label="Leave sessions" value={leaveDays} hint="Marked leave in this record" icon={<CalendarOff size={17} />} />
        <Stat label="Absences" value={absent} hint="Marked absent" tone={absent > 0 ? "warn" : "good"} />
        <Stat
          label="Accommodation"
          value={bed ? bed.bed.room.roomNumber : "—"}
          hint={bed ? `${bed.bed.room.block.name} · bed ${bed.bed.bedNumber}` : "Not allocated"}
          icon={<BedDouble size={17} />}
        />
      </div>

      <div className="grid-2">
        <section className="card">
          <h2 style={{ marginBottom: "0.7rem" }}>Personal record</h2>
          <div className="profile-top">
            {trainee.photoUrl ? (
              <Image
                src={trainee.photoUrl}
                alt={`Photograph of ${trainee.fullName}`}
                width={96}
                height={120}
                className="enroll-photo-thumb"
                unoptimized
              />
            ) : (
              <div className="enroll-photo-thumb placeholder" style={{ width: 96, height: 120 }}>
                No photo
              </div>
            )}
            <div>
              <span className="kicker">Chest {trainee.chestNo}</span>
              <strong style={{ display: "block", marginTop: "0.2rem" }}>
                {trainee.batch ? (trainee.batch.number ? `Batch ${trainee.batch.number}` : trainee.batch.code) : "No batch"}
              </strong>
              <span className="muted tiny">Photograph submitted with the enrolment form.</span>
            </div>
          </div>
          <dl className="profile-grid">
            <div>
              <dt>Chest number</dt>
              <dd>{trainee.chestNo}</dd>
            </div>
            <div>
              <dt>Admission number</dt>
              <dd>{trainee.admissionNo}</dd>
            </div>
            <div>
              <dt>Date of birth</dt>
              <dd>{formatDate(trainee.dateOfBirth)}</dd>
            </div>
            <div>
              <dt>Gender</dt>
              <dd>{trainee.gender ?? "—"}</dd>
            </div>
            <div>
              <dt>Blood group</dt>
              <dd>{trainee.bloodGroup ?? "—"}</dd>
            </div>
            <div>
              <dt>Mobile</dt>
              <dd>{trainee.mobile ?? "—"}</dd>
            </div>
            <div>
              <dt>Home district</dt>
              <dd>{trainee.district ?? "—"}</dd>
            </div>
            <div>
              <dt>Unit</dt>
              <dd>{trainee.unit ?? "—"}</dd>
            </div>
            <div>
              <dt>Education</dt>
              <dd>{trainee.education ?? "—"}</dd>
            </div>
            <div>
              <dt>Joining date</dt>
              <dd>{formatDate(trainee.joiningDate)}</dd>
            </div>
            <div>
              <dt>Batch</dt>
              <dd>{trainee.batch?.code ?? "—"}</dd>
            </div>
            <div>
              <dt>Squad</dt>
              <dd>{trainee.squad?.name ?? "—"}</dd>
            </div>
          </dl>

          {can(user, "trainee.archive") && trainee.status === "IN_TRAINING" && (
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: "0.8rem", marginTop: "0.6rem" }}>
              <span className="kicker" style={{ color: "var(--muted)" }}>Service status</span>
              <div className="inline" style={{ marginTop: "0.35rem" }}>
                <RecordAction
                  action={setTraineeStatus}
                  fields={{ id: trainee.id, status: "COMPLETED" }}
                  label="Mark completed"
                  variant="primary"
                  confirmText="Mark this trainee as having completed training?"
                />
                <RecordAction
                  action={setTraineeStatus}
                  fields={{ id: trainee.id, status: "RETURNED" }}
                  label="Returned to district"
                  withNote
                  noteRequired
                  noteLabel="Reason for return"
                />
                <RecordAction
                  action={setTraineeStatus}
                  fields={{ id: trainee.id, status: "ARCHIVED" }}
                  label="Archive record"
                  withNote
                  noteRequired
                  noteLabel="Reason for archiving"
                />
              </div>
            </div>
          )}

          {can(user, "trainee.archive") && trainee.status !== "IN_TRAINING" && (
            <div style={{ borderTop: "1px solid var(--border)", paddingTop: "0.8rem", marginTop: "0.6rem" }}>
              <RecordAction
                action={setTraineeStatus}
                fields={{ id: trainee.id, status: "IN_TRAINING" }}
                label="Reinstate to training"
                variant="primary"
                confirmText="Return this trainee to active training status?"
              />
            </div>
          )}
        </section>

        <section className="card">
          <h2 style={{ marginBottom: "0.7rem" }}>Leave history</h2>
          {trainee.leaves.length === 0 ? (
            <p className="muted small roomy">No leave applications recorded.</p>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Period</th>
                    <th>Days</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {trainee.leaves.map((leave) => (
                    <tr key={leave.id}>
                      <td>{leave.leaveType}</td>
                      <td className="nowrap">
                        {formatDate(leave.fromDate)} – {formatDate(leave.toDate)}
                      </td>
                      <td>{leave.days}</td>
                      <td>
                        <span
                          className={
                            leave.status === "APPROVED"
                              ? "badge badge-green"
                              : leave.status === "REJECTED"
                                ? "badge badge-red"
                                : "badge badge-gold"
                          }
                        >
                          {leave.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <h2 style={{ margin: "1rem 0 0.5rem" }}>Recent attendance</h2>
          {trainee.attendance.length === 0 ? (
            <p className="muted small roomy">No attendance has been marked yet.</p>
          ) : (
            <div className="table-wrap" style={{ maxHeight: 260, overflowY: "auto" }}>
              <table className="data">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Session</th>
                    <th>Status</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {trainee.attendance.slice(0, 12).map((record) => (
                    <tr key={record.id}>
                      <td className="nowrap">{formatDate(record.date)}</td>
                      <td>{record.session}</td>
                      <td>
                        <span
                          className={
                            record.status === "PRESENT"
                              ? "badge badge-green"
                              : record.status === "ABSENT"
                                ? "badge badge-red"
                                : "badge badge-gold"
                          }
                        >
                          {record.status}
                        </span>
                      </td>
                      <td className="small muted">{record.note ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <Attachments entityType="trainee" entityId={trainee.id} user={user} title="Cadet documents" />

      <section className="card" style={{ marginTop: "1rem" }}>
        <div className="card-head">
          <div>
            <h2>Sign-in account</h2>
            <p className="muted small">
              Username is the batch number and chest number (batch 70, chest 1 is <code>70-1</code>);
              the password is the mobile number given at enrolment. The account reaches only this
              recruit&apos;s own record, attendance, results and leave.
            </p>
          </div>
          <span className={trainee.user ? "badge badge-green" : "badge badge-grey"}>
            {trainee.user ? (trainee.user.isActive ? "ACTIVE" : "DISABLED") : "NOT CREATED"}
          </span>
        </div>

        {trainee.user ? (
          <p className="small" style={{ marginBottom: "0.7rem" }}>
            Username <code>{trainee.user.username}</code>
            <span className="cell-sub">
              {trainee.user.lastLoginAt
                ? `Last signed in ${formatDateTime(trainee.user.lastLoginAt)}`
                : "Has not signed in yet"}
            </span>
          </p>
        ) : (
          <p className="muted small" style={{ marginBottom: "0.7rem" }}>
            No sign-in is linked. Repairing it sets the username to{" "}
            <code>{trainee.batch?.number ?? "batch"}-{trainee.chestNo}</code> and the password to the
            registered mobile number.
          </p>
        )}

        {can(user, "trainee.update") && (
          <div className="inline">
            <ActionForm action={trainee.user ? resetTraineeLogin : provisionTraineeLogin} submitLabel={trainee.user ? "Reset password" : "Create login"}>
              <input type="hidden" name="id" value={trainee.id} />
            </ActionForm>
            {trainee.user && (
              <ActionForm action={provisionTraineeLogin} submitLabel="Repair role">
                <input type="hidden" name="id" value={trainee.id} />
              </ActionForm>
            )}
          </div>
        )}
      </section>

      <p className="muted tiny" style={{ marginTop: "0.8rem" }}>
        Record last updated {formatDateTime(trainee.updatedAt)} · joined {toDateInput(trainee.joiningDate)}
      </p>
    </div>
  );
}
