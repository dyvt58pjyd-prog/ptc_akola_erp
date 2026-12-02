import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can, visibleBatchIds } from "@/lib/auth";
import { PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { saveMarks } from "@/app/actions/exams";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePermission("exam.read");
  const scope = await visibleBatchIds(user);

  const assessment = await prisma.assessment.findUnique({
    where: { id },
    include: {
      batch: { select: { id: true, code: true, name: true } },
      subject: { select: { name: true } },
      marks: { include: { trainee: { select: { id: true, fullName: true, chestNo: true, admissionNo: true } } } },
    },
  });
  if (!assessment) notFound();
  if (scope !== null && !scope.includes(assessment.batchId)) notFound();

  const trainees = await prisma.trainee.findMany({
    where: { batchId: assessment.batchId, status: "IN_TRAINING" },
    orderBy: { chestNo: "asc" },
    select: { id: true, fullName: true, chestNo: true, admissionNo: true },
  });

  const markFor = (traineeId: string) => assessment.marks.find((mark) => mark.traineeId === traineeId);
  const scored = assessment.marks.filter((mark) => mark.marks !== null && !mark.absent);
  const absent = assessment.marks.filter((mark) => mark.absent).length;
  const passed = scored.filter((mark) => (mark.marks ?? 0) >= assessment.passMarks).length;
  const average = scored.length > 0 ? Math.round(scored.reduce((total, mark) => total + (mark.marks ?? 0), 0) / scored.length) : 0;
  const highest = scored.length > 0 ? Math.max(...scored.map((mark) => mark.marks ?? 0)) : 0;
  const passPercent = scored.length > 0 ? Math.round((passed / scored.length) * 100) : 0;

  return (
    <div>
      <Link href="/exams" className="btn btn-outline btn-sm" style={{ marginBottom: "0.8rem" }}>
        <ArrowLeft size={13} /> All assessments
      </Link>

      <PageHeader
        kicker={`${assessment.kind} · ${assessment.batch.code}`}
        title={assessment.title}
        description={`${assessment.subject?.name ?? "No subject"} · ${formatDate(assessment.date)} · maximum ${assessment.maxMarks}, pass ${assessment.passMarks}`}
      />

      <div className="stat-grid">
        <Stat label="Marks entered" value={`${scored.length}/${trainees.length}`} hint="Trainees with marks" tone={scored.length === trainees.length ? "good" : "warn"} />
        <Stat label="Class average" value={average} hint={`Highest ${highest}`} />
        <Stat label="Pass rate" value={`${passPercent}%`} hint={`${passed} of ${scored.length} passed`} tone={passPercent >= 80 ? "good" : passPercent >= 50 ? "warn" : "bad"} />
        <Stat label="Absent" value={absent} hint="Marked absent" tone={absent > 0 ? "warn" : "good"} />
      </div>

      {can(user, "exam.marks") && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <div className="card-head">
            <div>
              <h2>Enter marks</h2>
              <p className="muted small">
                Leave a field blank to keep an existing mark unchanged. Tick absent only where the trainee did not appear.
              </p>
            </div>
          </div>

          <ActionForm action={saveMarks} submitLabel="Save marks">
            <input type="hidden" name="assessmentId" value={assessment.id} />
            <div className="table-wrap" style={{ maxHeight: 420, overflowY: "auto" }}>
              <table className="data">
                <thead>
                  <tr>
                    <th>Chest no.</th>
                    <th>Trainee</th>
                    <th style={{ width: 140 }}>Marks / {assessment.maxMarks}</th>
                    <th style={{ width: 90 }}>Absent</th>
                  </tr>
                </thead>
                <tbody>
                  {trainees.map((trainee) => {
                    const mark = markFor(trainee.id);
                    return (
                      <tr key={trainee.id}>
                        <td>{trainee.chestNo}</td>
                        <td>
                          <span className="cell-strong">{trainee.fullName}</span>
                          <span className="cell-sub">{trainee.admissionNo}</span>
                        </td>
                        <td>
                          <input
                            name={`m:${trainee.id}`}
                            type="number"
                            min={0}
                            max={assessment.maxMarks}
                            step="0.5"
                            className="input"
                            defaultValue={mark?.marks ?? ""}
                            disabled={mark?.absent}
                          />
                        </td>
                        <td>
                          <label className="inline tiny">
                            <input type="checkbox" name={`a:${trainee.id}`} defaultChecked={mark?.absent ?? false} /> absent
                          </label>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Result sheet</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Chest no.</th>
                <th>Trainee</th>
                <th>Marks</th>
                <th>Percentage</th>
                <th>Result</th>
                <th>Entered by</th>
              </tr>
            </thead>
            <tbody>
              {trainees.map((trainee) => {
                const mark = markFor(trainee.id);
                const percentage = mark?.marks != null ? Math.round((mark.marks / assessment.maxMarks) * 100) : null;
                return (
                  <tr key={trainee.id}>
                    <td>{trainee.chestNo}</td>
                    <td>
                      <span className="cell-strong">{trainee.fullName}</span>
                      <span className="cell-sub">{trainee.admissionNo}</span>
                    </td>
                    <td>{mark?.absent ? "ABSENT" : mark?.marks ?? "—"}</td>
                    <td>{percentage !== null ? `${percentage}%` : "—"}</td>
                    <td>
                      {mark?.absent ? (
                        <span className="badge badge-grey">ABSENT</span>
                      ) : mark?.marks == null ? (
                        <span className="badge badge-grey">NOT ENTERED</span>
                      ) : (mark.marks ?? 0) >= assessment.passMarks ? (
                        <span className="badge badge-green">PASS</span>
                      ) : (
                        <span className="badge badge-red">FAIL</span>
                      )}
                    </td>
                    <td className="tiny muted">{mark?.enteredBy ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
