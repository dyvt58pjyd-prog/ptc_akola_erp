import { prisma } from "@/lib/prisma";
import { requirePermission, can, visibleBatchIds } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { addFitnessRecord } from "@/app/actions/welfare";
import { formatDate, istToday, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function FitnessPage() {
  const user = await requirePermission("fitness.read");
  const scope = await visibleBatchIds(user);

  const [records, trainees] = await Promise.all([
    prisma.fitnessRecord.findMany({
      where: scope ? { trainee: { batchId: { in: scope } } } : {},
      orderBy: { recordedAt: "desc" },
      take: 40,
      include: { trainee: { select: { fullName: true, admissionNo: true, chestNo: true, batch: { select: { code: true } } } } },
    }),
    prisma.trainee.findMany({
      where: { status: "IN_TRAINING", ...(scope ? { batchId: { in: scope } } : {}) },
      orderBy: [{ batchId: "asc" }, { chestNo: "asc" }],
      take: 300,
      select: { id: true, fullName: true, admissionNo: true, chestNo: true, batch: { select: { code: true } } },
    }),
  ]);

  const passed = records.filter((record) => record.verdict === "PASS").length;
  const rate = records.length > 0 ? Math.round((passed / records.length) * 100) : 0;
  const bmi = (heightCm: number | null, weightKg: number | null) =>
    heightCm && weightKg ? Math.round((weightKg / Math.pow(heightCm / 100, 2)) * 10) / 10 : null;

  return (
    <div>
      <PageHeader
        kicker="Module F · Physical training"
        title="Fitness assessments"
        description="Height, weight, endurance and strength tests with a pass/fail verdict. Individual results are visible to the trainee's instructors and the medical section."
      />

      <div className="stat-grid">
        <Stat label="Records" value={records.length} hint="Most recent assessments" />
        <Stat label="Pass rate" value={`${rate}%`} hint={`${passed} of ${records.length} passed`} tone={rate >= 80 ? "good" : rate >= 50 ? "warn" : "bad"} />
        <Stat label="Trainees covered" value={trainees.length} hint="Eligible for assessment" />
        <Stat label="Latest test" value={records[0] ? formatDate(records[0].recordedAt) : "—"} hint="Most recent record" />
      </div>

      {can(user, "fitness.manage") && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Record assessment</h2>
          <ActionForm action={addFitnessRecord} submitLabel="Save assessment" resetOnSuccess={false}>
            <div className="row-2">
              <div className="field">
                <label>
                  Trainee <span className="req">*</span>
                </label>
                <select name="traineeId" className="select" required defaultValue="">
                  <option value="" disabled>
                    Select a trainee
                  </option>
                  {trainees.map((trainee) => (
                    <option key={trainee.id} value={trainee.id}>
                      Chest {trainee.chestNo} · {trainee.batch?.code ?? "—"} — {trainee.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>
                  Date <span className="req">*</span>
                </label>
                <input name="recordedAt" type="date" className="input" required defaultValue={toDateInput(istToday())} />
              </div>
            </div>
            <div className="row-3">
              <div className="field">
                <label>Height (cm)</label>
                <input name="heightCm" type="number" min={120} max={220} className="input" placeholder="170" />
              </div>
              <div className="field">
                <label>Weight (kg)</label>
                <input name="weightKg" type="number" min={35} max={140} step="0.1" className="input" placeholder="65" />
              </div>
              <div className="field">
                <label>1600 m run (seconds)</label>
                <input name="runSeconds" type="number" min={300} max={2400} className="input" placeholder="840" />
              </div>
            </div>
            <div className="row-3">
              <div className="field">
                <label>Push-ups</label>
                <input name="pushUps" type="number" min={0} max={200} className="input" />
              </div>
              <div className="field">
                <label>Sit-ups</label>
                <input name="sitUps" type="number" min={0} max={200} className="input" />
              </div>
              <div className="field">
                <label>Verdict</label>
                <select name="verdict" className="select" defaultValue="PASS">
                  <option value="PASS">PASS</option>
                  <option value="FAIL">FAIL</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label>Notes</label>
              <input name="notes" className="input" placeholder="Optional remark for the record" />
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Recent assessments</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                <th>Trainee</th>
                <th>Batch</th>
                <th>Height</th>
                <th>Weight</th>
                <th>BMI</th>
                <th>1600 m</th>
                <th>Push-ups</th>
                <th>Sit-ups</th>
                <th>Verdict</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <EmptyRow colSpan={10} message="No fitness assessments recorded yet." />
              ) : (
                records.map((record) => {
                  const value = bmi(record.heightCm, record.weightKg);
                  return (
                    <tr key={record.id}>
                      <td className="nowrap">{formatDate(record.recordedAt)}</td>
                      <td>
                        <span className="cell-strong">{record.trainee.fullName}</span>
                        <span className="cell-sub">
                          Chest {record.trainee.chestNo} · {record.trainee.admissionNo}
                        </span>
                      </td>
                      <td>{record.trainee.batch?.code ?? "—"}</td>
                      <td>{record.heightCm ?? "—"}</td>
                      <td>{record.weightKg ?? "—"}</td>
                      <td>
                        {value !== null ? (
                          <span className={value >= 18.5 && value <= 27 ? "badge badge-green" : "badge badge-gold"}>{value}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{record.runSeconds ? `${Math.floor(record.runSeconds / 60)}m ${record.runSeconds % 60}s` : "—"}</td>
                      <td>{record.pushUps ?? "—"}</td>
                      <td>{record.sitUps ?? "—"}</td>
                      <td>
                        <span className={record.verdict === "PASS" ? "badge badge-green" : "badge badge-red"}>{record.verdict}</span>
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
