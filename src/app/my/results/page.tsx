import { prisma } from "@/lib/prisma";
import { requireTrainee } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MyResultsPage() {
  const { trainee } = await requireTrainee();

  const marks = await prisma.mark.findMany({
    where: { traineeId: trainee.id },
    include: {
      assessment: {
        select: { title: true, kind: true, date: true, maxMarks: true, passMarks: true },
      },
    },
    orderBy: { assessment: { date: "desc" } },
  });

  const entered = marks.filter((mark) => !mark.absent && mark.marks != null);
  const passed = entered.filter((mark) => (mark.marks ?? 0) >= mark.assessment.passMarks).length;
  const average =
    entered.length > 0
      ? Math.round(
          entered.reduce((total, mark) => total + ((mark.marks ?? 0) / mark.assessment.maxMarks) * 100, 0) / entered.length
        )
      : null;

  return (
    <div>
      <PageHeader
        kicker={`Chest no. ${trainee.chestNo} · ${trainee.admissionNo}`}
        title="My examination results"
        description="Marks entered by your instructors against each assessment. An assessment appears here as soon as your marks are recorded."
      />

      <div className="stat-grid">
        <Stat label="Assessments" value={marks.length} hint="On your record" />
        <Stat label="Cleared" value={passed} hint={`Pass mark per paper`} tone={passed > 0 ? "good" : "warn"} />
        <Stat label="Average" value={average !== null ? `${average}%` : "—"} hint="Across entered papers" tone={average !== null && average >= 40 ? "good" : "warn"} />
        <Stat label="Batch" value={trainee.batch?.code ?? "—"} hint={trainee.batch?.name ?? "No batch"} />
      </div>

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Result sheet</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Assessment</th>
                <th>Type</th>
                <th>Date</th>
                <th>Marks</th>
                <th>Percentage</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {marks.length === 0 ? (
                <EmptyRow colSpan={6} message="No marks have been entered for you yet." />
              ) : (
                marks.map((mark) => {
                  const percentage =
                    !mark.absent && mark.marks != null
                      ? Math.round((mark.marks / mark.assessment.maxMarks) * 100)
                      : null;
                  const cleared = mark.marks != null && mark.marks >= mark.assessment.passMarks;
                  return (
                    <tr key={mark.id}>
                      <td className="cell-strong">{mark.assessment.title}</td>
                      <td>
                        <span className="badge badge-grey">{mark.assessment.kind}</span>
                      </td>
                      <td className="nowrap">{formatDate(mark.assessment.date)}</td>
                      <td>
                        {mark.absent ? "ABSENT" : mark.marks != null ? `${mark.marks} / ${mark.assessment.maxMarks}` : "—"}
                      </td>
                      <td>{percentage !== null ? `${percentage}%` : "—"}</td>
                      <td>
                        {mark.absent ? (
                          <span className="badge badge-grey">ABSENT</span>
                        ) : mark.marks == null ? (
                          <span className="badge badge-grey">PENDING</span>
                        ) : cleared ? (
                          <span className="badge badge-green">PASS</span>
                        ) : (
                          <span className="badge badge-red">FAIL</span>
                        )}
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
