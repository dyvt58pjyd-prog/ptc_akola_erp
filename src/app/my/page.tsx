import Link from "next/link";
import Image from "next/image";
import { Megaphone, Ticket } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireTrainee } from "@/lib/auth";
import { PageHeader, Stat } from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/format";
import { getLocale, phrase } from "@/lib/i18n";
import { GATE_PASS_STATE, gatePassState, gatePassStateLabel, gatePassWindow } from "@/lib/gatepass";

export const dynamic = "force-dynamic";

export default async function MyOverviewPage() {
  const { trainee } = await requireTrainee();
  const locale = await getLocale();

  const [attendance, leaves, marks, notices] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { traineeId: trainee.id },
      orderBy: [{ date: "desc" }, { session: "asc" }],
      take: 400,
    }),
    prisma.leaveApplication.findMany({
      where: { traineeId: trainee.id },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.mark.findMany({
      where: { traineeId: trainee.id },
      include: { assessment: { select: { title: true, kind: true, date: true, maxMarks: true, passMarks: true } } },
      orderBy: { assessment: { date: "desc" } },
      take: 6,
    }),
    prisma.announcement.findMany({
      where: {
        publishedAt: { not: null },
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        AND: [
          {
            OR: [
              { audience: "ALL" },
              { audience: "TRAINEE" },
              ...(trainee.batchId ? [{ audience: "BATCH", batchId: trainee.batchId }] : []),
            ],
          },
        ],
      },
      orderBy: { publishedAt: "desc" },
      take: 4,
      select: { id: true, title: true, body: true, publishedAt: true },
    }),
  ]);

  const sessions = attendance.length;
  const present = attendance.filter((record) => record.status === "PRESENT" || record.status === "OD").length;
  const absent = attendance.filter((record) => record.status === "ABSENT").length;
  const onLeave = attendance.filter((record) => record.status === "LEAVE").length;
  const rate = sessions > 0 ? Math.round((present / sessions) * 100) : 0;

  const scored = marks.filter((mark) => !mark.absent && mark.marks != null);
  const latest = scored[0];
  const latestPercent =
    latest && latest.marks != null ? Math.round((latest.marks / latest.assessment.maxMarks) * 100) : null;

  const gatePasses = await prisma.gatePass.findMany({
    where: { traineeId: trainee.id },
    orderBy: { issuedAt: "desc" },
    take: 6,
  });
  const activePass = gatePasses.find((pass) => gatePassState(pass) === "ACTIVE");

  return (
    <div>
      <PageHeader
        kicker={`Chest no. ${trainee.chestNo} · ${trainee.admissionNo}`}
        title={trainee.fullName}
        description={`${trainee.batch ? `${trainee.batch.code} — ${trainee.batch.name}` : "No batch assigned"}${
          trainee.squad ? ` · Squad ${trainee.squad.name}` : ""
        } · ${trainee.status.replace("_", " ").toLowerCase()}`}
      />

      <div className="stat-grid">
        <Stat label="Attendance" value={`${rate}%`} hint={`${present} of ${sessions} sessions`} tone={rate >= 85 ? "good" : rate >= 60 ? "warn" : "bad"} />
        <Stat label="Absences" value={absent} hint="Marked absent" tone={absent > 0 ? "warn" : "good"} />
        <Stat label="Leave sessions" value={onLeave} hint="Marked leave" />
        <Stat
          label="Latest result"
          value={latestPercent !== null ? `${latestPercent}%` : "—"}
          hint={latest ? latest.assessment.title : "No marks yet"}
          tone={latestPercent !== null && latestPercent >= 40 ? "good" : "warn"}
        />
      </div>

      {activePass && (
        <div className="alert alert-success" style={{ marginBottom: "1rem" }}>
          <Ticket size={15} />
          <span>
            Gate pass <strong>{activePass.passNo}</strong> is valid until {formatDateTime(activePass.toAt)}.{" "}
            <Link href={`/gate-pass/${activePass.id}`} style={{ fontWeight: 700, textDecoration: "underline" }}>
              Open and print it
            </Link>
            .
          </span>
        </div>
      )}

      <div className="grid-2">
        <section className="card">
          <h2 style={{ marginBottom: "0.7rem" }}>{phrase(locale, "My record")}</h2>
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
                {phrase(locale, "No photo")}
              </div>
            )}
            <div>
              <span className="kicker">Chest {trainee.chestNo}</span>
              <strong style={{ display: "block", marginTop: "0.2rem" }}>
                {trainee.batch ? (trainee.batch.number ? `Batch ${trainee.batch.number}` : trainee.batch.code) : "No batch"}
              </strong>
              <span className="muted tiny">{phrase(locale, "Photo from your enrolment form.")}</span>
            </div>
          </div>
          <dl className="profile-grid">
            <div>
              <dt>{phrase(locale, "Chest number")}</dt>
              <dd>{trainee.chestNo}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Admission number")}</dt>
              <dd>{trainee.admissionNo}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Batch")}</dt>
              <dd>{trainee.batch?.code ?? "—"}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Squad")}</dt>
              <dd>{trainee.squad?.name ?? "—"}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Date of birth")}</dt>
              <dd>{formatDate(trainee.dateOfBirth)}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Blood group")}</dt>
              <dd>{trainee.bloodGroup ?? "—"}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Mobile")}</dt>
              <dd>{trainee.mobile ?? "—"}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Home district")}</dt>
              <dd>{trainee.district ?? "—"}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Joining date")}</dt>
              <dd>{formatDate(trainee.joiningDate)}</dd>
            </div>
            <div>
              <dt>{phrase(locale, "Education")}</dt>
              <dd>{trainee.education ?? "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="card">
          <div className="card-head">
            <div>
              <h2>{phrase(locale, "My leave")}</h2>
              <p className="muted small">
                {phrase(locale, "Apply online and track the decision of the approving authority.")}
              </p>
            </div>
            <Link href="/my/leave" className="btn btn-outline btn-sm">
              {phrase(locale, "Apply")}
            </Link>
          </div>

          {leaves.length === 0 ? (
            <p className="muted small roomy">{phrase(locale, "No applications yet.")}</p>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>{phrase(locale, "Type")}</th>
                    <th>{phrase(locale, "Period")}</th>
                    <th>{phrase(locale, "Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {leaves.map((leave) => (
                    <tr key={leave.id}>
                      <td>{leave.leaveType}</td>
                      <td className="nowrap">
                        {formatDate(leave.fromDate)} – {formatDate(leave.toDate)}
                      </td>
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

          <h2 style={{ margin: "1rem 0 0.5rem" }}>{phrase(locale, "Notice board")}</h2>
          {notices.length === 0 ? (
            <p className="muted small">{phrase(locale, "No notices for you right now.")}</p>
          ) : (
            <ul className="self-notices">
              {notices.map((notice) => (
                <li key={notice.id}>
                  <strong>
                    <Megaphone size={12} /> {notice.title}
                  </strong>
                  <span>{notice.body}</span>
                  <small>{formatDateTime(notice.publishedAt)}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card" style={{ marginTop: "1rem" }}>
        <div className="card-head">
          <div>
            <h2>{phrase(locale, "My gate passes")}</h2>
            <p className="muted small">
              {phrase(locale, "Issued by the Principal or Vice Principal. A pass expires at its return time and stays on record.")}
            </p>
          </div>
          <Link href="/my/outpasses" className="btn btn-outline btn-sm">
            <Ticket size={13} /> {phrase(locale, "All gate passes")}
          </Link>
        </div>

        {gatePasses.length === 0 ? (
          <p className="muted small">{phrase(locale, "No gate pass has been issued to you.")}</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>{phrase(locale, "Pass number")}</th>
                  <th>{phrase(locale, "Valid window")}</th>
                  <th>{phrase(locale, "Status")}</th>
                  <th className="right">{phrase(locale, "Print")}</th>
                </tr>
              </thead>
              <tbody>
                {gatePasses.map((pass) => {
                  const state = gatePassState(pass);
                  return (
                    <tr key={pass.id}>
                      <td>
                        <code className="cell-strong">{pass.passNo}</code>
                      </td>
                      <td className="nowrap small">{gatePassWindow(pass.fromAt, pass.toAt)}</td>
                      <td>
                        <span className={`badge ${GATE_PASS_STATE[state].badge}`}>{gatePassStateLabel(locale, state)}</span>
                      </td>
                      <td className="right">
                        <Link href={`/gate-pass/${pass.id}`} className="btn btn-outline btn-sm">
                          {phrase(locale, "Print")}
                        </Link>
                      </td>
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
