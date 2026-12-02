import { CalendarCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can, visibleBatchIds } from "@/lib/auth";
import { PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { correctAttendance, markAttendance } from "@/app/actions/attendance";
import { formatDate, istToday, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUSES = ["PRESENT", "ABSENT", "LEAVE", "OD", "LATE"];

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ batch?: string; date?: string; session?: string }>;
}) {
  const params = await searchParams;
  const user = await requirePermission("attendance.read");
  const scope = await visibleBatchIds(user);

  const batches = await prisma.batch.findMany({
    where: { status: { not: "ARCHIVED" }, ...(scope ? { id: { in: scope } } : {}) },
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true },
  });

  if (batches.length === 0) {
    return (
      <div>
        <PageHeader kicker="Module D · Attendance" title="Daily attendance" />
        <div className="card empty">No batches are assigned to your account, so there is no register to mark.</div>
      </div>
    );
  }

  const batchId = batches.some((batch) => batch.id === params.batch) ? (params.batch as string) : batches[0].id;
  const dateValue = toDateInput(istToday()) === params.date || !params.date ? toDateInput(istToday()) : params.date;
  const date = new Date(`${dateValue}T00:00:00.000Z`);
  const session = params.session === "AFTERNOON" ? "AFTERNOON" : "MORNING";

  const batch = batches.find((item) => item.id === batchId)!;
  const trainees = await prisma.trainee.findMany({
    where: { batchId, status: "IN_TRAINING" },
    orderBy: { chestNo: "asc" },
    include: { attendance: { where: { date, session } } },
  });

  const marked = trainees.filter((trainee) => trainee.attendance.length > 0);
  const present = marked.filter((trainee) => ["PRESENT", "OD"].includes(trainee.attendance[0]?.status ?? "")).length;
  const canMark = can(user, "attendance.mark") && dateValue === toDateInput(istToday());
  const canCorrect = can(user, "attendance.correct");

  return (
    <div>
      <PageHeader
        kicker="Module D · Attendance"
        title="Daily attendance"
        description="One record per trainee, per date, per session. Past dates require the correction capability and every correction is audited with a reason."
      />

      <div className="stat-grid">
        <Stat label="Batch" value={batch.code} hint={batch.name} icon={<CalendarCheck size={17} />} />
        <Stat label="Date" value={formatDate(date)} hint={`${session.toLowerCase()} session`} />
        <Stat label="Marked" value={`${marked.length}/${trainees.length}`} hint="Trainees marked this session" tone={marked.length === trainees.length ? "good" : "warn"} />
        <Stat label="Present" value={present} hint="Including on-duty" tone="good" />
      </div>

      <section className="card" style={{ marginBottom: "1rem" }}>
        <form method="get" action="/attendance" className="filter-bar">
          <select name="batch" defaultValue={batchId} className="select">
            {batches.map((item) => (
              <option key={item.id} value={item.id}>
                {item.code} — {item.name}
              </option>
            ))}
          </select>
          <input type="date" name="date" defaultValue={dateValue} className="input" style={{ maxWidth: 180 }} max={toDateInput(istToday())} />
          <select name="session" defaultValue={session} className="select">
            <option value="MORNING">Morning</option>
            <option value="AFTERNOON">Afternoon</option>
          </select>
          <button type="submit" className="btn btn-outline btn-sm">Load register</button>
        </form>
      </section>

      {canMark && trainees.length > 0 && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <div className="card-head">
            <div>
              <h2>Mark register</h2>
              <p className="muted small">
                {batch.code} · {formatDate(date)} · {session.toLowerCase()} — saving overwrites the marks for this session only.
              </p>
            </div>
            <span className="badge badge-navy">{trainees.length} trainees</span>
          </div>

          <ActionForm action={markAttendance} submitLabel="Save attendance">
            <input type="hidden" name="batchId" value={batchId} />
            <input type="hidden" name="date" value={dateValue} />
            <input type="hidden" name="session" value={session} />

            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Chest no.</th>
                    <th>Name</th>
                    <th style={{ width: 170 }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {trainees.map((trainee) => (
                    <tr key={trainee.id}>
                      <td>{trainee.chestNo}</td>
                      <td>
                        <span className="cell-strong">{trainee.fullName}</span>
                        <span className="cell-sub">{trainee.admissionNo}</span>
                      </td>
                      <td>
                        <select name={`s:${trainee.id}`} className="select" defaultValue={trainee.attendance[0]?.status ?? "PRESENT"}>
                          {STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ActionForm>
        </section>
      )}

      {!canMark && !canCorrect && (
        <div className="alert alert-info">
          Attendance is read-only for this account, or the selected date is not today. Select today's date to mark, or ask for the
          correction capability for past dates.
        </div>
      )}

      <section className="card">
        <div className="card-head">
          <div>
            <h2>Session record</h2>
            <p className="muted small">
              {formatDate(date)} · {session.toLowerCase()} · {marked.length} marked of {trainees.length}
            </p>
          </div>
        </div>

        {trainees.length === 0 ? (
          <p className="empty">This batch has no trainees in training.</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Chest no.</th>
                  <th>Trainee</th>
                  <th>Status</th>
                  <th>Note</th>
                  <th>Marked</th>
                  {canCorrect && <th className="right">Correct</th>}
                </tr>
              </thead>
              <tbody>
                {trainees.map((trainee) => {
                  const record = trainee.attendance[0];
                  return (
                    <tr key={trainee.id}>
                      <td>{trainee.chestNo}</td>
                      <td>
                        <span className="cell-strong">{trainee.fullName}</span>
                        <span className="cell-sub">{trainee.admissionNo}</span>
                      </td>
                      <td>
                        {record ? (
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
                        ) : (
                          <span className="badge badge-grey">NOT MARKED</span>
                        )}
                      </td>
                      <td className="small muted">{record?.note ?? "—"}</td>
                      <td className="nowrap tiny muted">
                        {record ? (canCorrect ? "audited record" : "recorded") : "—"}
                      </td>
                      {canCorrect && (
                        <td className="right">
                          {record && (
                            <details>
                              <summary className="btn btn-outline btn-sm" style={{ display: "inline-flex", cursor: "pointer" }}>
                                Change with reason
                              </summary>
                              <div style={{ marginTop: "0.4rem", minWidth: 210 }}>
                                <ActionForm action={correctAttendance} submitLabel="Save correction" resetOnSuccess={false}>
                                  <input type="hidden" name="recordId" value={record.id} />
                                  <div className="field">
                                    <label>New status</label>
                                    <select name="status" className="select" defaultValue={record.status}>
                                      {STATUSES.map((status) => (
                                        <option key={status} value={status}>
                                          {status}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="field">
                                    <label>Reason *</label>
                                    <input name="note" className="input" required minLength={3} placeholder="Why is this being corrected?" />
                                  </div>
                                </ActionForm>
                              </div>
                            </details>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
