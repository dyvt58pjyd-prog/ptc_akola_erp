import Link from "next/link";
import { Award } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can, visibleBatchIds } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { createAssessment } from "@/app/actions/exams";
import { formatDate, istToday, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

const KINDS = ["THEORY", "PRACTICAL", "PT", "DRILL", "WEAPON"];

export default async function ExamsPage() {
  const user = await requirePermission("exam.read");
  const scope = await visibleBatchIds(user);

  const [batches, assessments, subjects] = await Promise.all([
    prisma.batch.findMany({
      where: scope ? { id: { in: scope } } : {},
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true },
    }),
    prisma.assessment.findMany({
      where: scope ? { batchId: { in: scope } } : {},
      orderBy: { date: "desc" },
      include: {
        batch: { select: { code: true } },
        subject: { select: { name: true } },
        marks: { select: { marks: true, absent: true } },
      },
    }),
    prisma.subject.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
  ]);

  const scored = assessments.flatMap((assessment) =>
    assessment.marks.filter((mark) => !mark.absent && mark.marks !== null).map((mark) => ({ assessment, mark }))
  );
  const passed = scored.filter(({ assessment, mark }) => (mark.marks ?? 0) >= assessment.passMarks).length;
  const passRate = scored.length > 0 ? Math.round((passed / scored.length) * 100) : 0;
  const totalAbsent = assessments.reduce((total, a) => total + a.marks.filter((m) => m.absent).length, 0);

  return (
    <div>
      <PageHeader
        kicker="Module C · Examinations"
        title="Assessments and results"
        description="Theory, practical, PT, drill and weapon assessments per batch. Marks are stored per assessment so results always reconcile with the entries."
      />

      <div className="stat-grid">
        <Stat label="Assessments" value={assessments.length} hint="Across visible batches" icon={<Award size={17} />} />
        <Stat label="Marks recorded" value={scored.length} hint="Entered marks" />
        <Stat label="Pass rate" value={`${passRate}%`} hint="Against each assessment's pass mark" tone={passRate >= 80 ? "good" : passRate >= 50 ? "warn" : "bad"} />
        <Stat label="Absentees" value={totalAbsent} hint="Marked absent across assessments" tone={totalAbsent > 0 ? "warn" : "good"} />
      </div>

      {can(user, "exam.manage") && batches.length > 0 && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Create assessment</h2>
          <ActionForm action={createAssessment} submitLabel="Create assessment" resetOnSuccess={false}>
            <div className="row-2">
              <div className="field">
                <label>
                  Title <span className="req">*</span>
                </label>
                <input name="title" className="input" required placeholder="IPC & CrPC — Final" />
              </div>
              <div className="field">
                <label>Batch</label>
                <select name="batchId" className="select" required defaultValue={batches[0].id}>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.code} — {batch.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="row-3">
              <div className="field">
                <label>Type</label>
                <select name="kind" className="select" defaultValue="THEORY">
                  {KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {kind}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>
                  Date <span className="req">*</span>
                </label>
                <input name="date" type="date" className="input" required defaultValue={toDateInput(istToday())} />
              </div>
              <div className="field">
                <label>Subject</label>
                <select name="subjectId" className="select" defaultValue="">
                  <option value="">— none —</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.code} — {subject.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>Maximum marks</label>
                <input name="maxMarks" type="number" min={1} max={500} defaultValue={100} className="input" />
              </div>
              <div className="field">
                <label>Pass marks</label>
                <input name="passMarks" type="number" min={0} max={500} defaultValue={40} className="input" />
              </div>
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Assessments</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Batch</th>
                <th>Type</th>
                <th>Date</th>
                <th>Max / pass</th>
                <th>Entered</th>
                <th>Average</th>
                <th className="right">Open</th>
              </tr>
            </thead>
            <tbody>
              {assessments.length === 0 ? (
                <EmptyRow colSpan={8} message="No assessments have been created yet." />
              ) : (
                assessments.map((assessment) => {
                  const entered = assessment.marks.filter((mark) => mark.marks !== null && !mark.absent);
                  const average =
                    entered.length > 0
                      ? Math.round(entered.reduce((total, mark) => total + (mark.marks ?? 0), 0) / entered.length)
                      : 0;
                  return (
                    <tr key={assessment.id}>
                      <td>
                        <span className="cell-strong">{assessment.title}</span>
                        <span className="cell-sub">{assessment.subject?.name ?? "No subject"}</span>
                      </td>
                      <td>{assessment.batch.code}</td>
                      <td>
                        <span className="badge badge-navy">{assessment.kind}</span>
                      </td>
                      <td className="nowrap">{formatDate(assessment.date)}</td>
                      <td>
                        {assessment.maxMarks} / {assessment.passMarks}
                      </td>
                      <td>
                        {entered.length}/{assessment.marks.length}
                      </td>
                      <td>{average}</td>
                      <td className="right">
                        <Link href={`/exams/${assessment.id}`} className="btn btn-outline btn-sm">
                          Marks & results
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
