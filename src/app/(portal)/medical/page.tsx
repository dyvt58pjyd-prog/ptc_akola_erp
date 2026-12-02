import { ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { addMedicalRecord } from "@/app/actions/welfare";
import { formatDate, istToday, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MedicalPage() {
  const user = await requirePermission("medical.read");

  const [records, trainees] = await Promise.all([
    prisma.medicalRecord.findMany({
      orderBy: { examinedAt: "desc" },
      take: 40,
      include: { trainee: { select: { fullName: true, admissionNo: true, chestNo: true } } },
    }),
    prisma.trainee.findMany({
      where: { status: "IN_TRAINING" },
      orderBy: [{ batchId: "asc" }, { chestNo: "asc" }],
      take: 300,
      select: { id: true, fullName: true, admissionNo: true, chestNo: true, batch: { select: { code: true } } },
    }),
  ]);

  const fit = records.filter((record) => record.fitness === "FIT").length;
  const unfit = records.filter((record) => record.fitness === "UNFIT").length;
  const treatment = records.filter((record) => record.fitness === "UNDER_TREATMENT").length;

  return (
    <div>
      <PageHeader
        kicker="Module M · Medical (restricted)"
        title="Medical records"
        description="Confidential clinical records. Access is limited to the medical section and the Principal, and every entry is audited."
      />

      <div className="alert alert-error" style={{ marginBottom: "0.9rem" }}>
        <ShieldAlert size={16} /> Restricted class of data. Do not export, screenshot or share outside the medical section.
      </div>

      <div className="stat-grid">
        <Stat label="Records" value={records.length} hint="Most recent examinations" />
        <Stat label="Fit" value={fit} tone="good" hint="Declared fit" />
        <Stat label="Under treatment" value={treatment} tone="warn" hint="Ongoing care" />
        <Stat label="Unfit" value={unfit} tone="bad" hint="Declared unfit" />
      </div>

      {can(user, "medical.write") && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Record examination</h2>
          <ActionForm action={addMedicalRecord} submitLabel="Save record" resetOnSuccess={false}>
            <div className="row-3">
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
                <label>Examined on</label>
                <input name="examinedAt" type="date" className="input" defaultValue={toDateInput(istToday())} />
              </div>
              <div className="field">
                <label>Category</label>
                <select name="category" className="select" defaultValue="EXAMINATION">
                  {["EXAMINATION", "INCIDENT", "REFERRAL", "FITNESS"].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>Fitness outcome</label>
                <select name="fitness" className="select" defaultValue="FIT">
                  <option value="FIT">FIT</option>
                  <option value="UNDER_TREATMENT">UNDER TREATMENT</option>
                  <option value="UNFIT">UNFIT</option>
                </select>
              </div>
              <div className="field">
                <label>
                  Clinical notes <span className="req">*</span>
                </label>
                <input name="notes" className="input" required minLength={5} placeholder="Findings, rest advised, review date…" />
              </div>
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Examination register</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                <th>Trainee</th>
                <th>Category</th>
                <th>Fitness</th>
                <th>Notes</th>
                <th>Medical officer</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 ? (
                <EmptyRow colSpan={6} message="No medical records on file." />
              ) : (
                records.map((record) => (
                  <tr key={record.id}>
                    <td className="nowrap">{formatDate(record.examinedAt)}</td>
                    <td>
                      <span className="cell-strong">{record.trainee.fullName}</span>
                      <span className="cell-sub">
                        Chest {record.trainee.chestNo} · {record.trainee.admissionNo}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-grey">{record.category}</span>
                    </td>
                    <td>
                      <span
                        className={
                          record.fitness === "FIT" ? "badge badge-green" : record.fitness === "UNFIT" ? "badge badge-red" : "badge badge-gold"
                        }
                      >
                        {record.fitness.replace("_", " ")}
                      </span>
                    </td>
                    <td className="small" style={{ maxWidth: 380 }}>
                      {record.notes ?? "—"}
                    </td>
                    <td className="small">{record.officerName ?? "—"}</td>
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
