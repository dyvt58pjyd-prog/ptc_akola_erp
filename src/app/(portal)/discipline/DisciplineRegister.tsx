import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { openCase, closeCase } from "@/app/actions/welfare";
import { formatDate } from "@/lib/format";

export type DisciplineView = "cadets" | "staff";

/**
 * Cadet discipline and staff discipline are separate files. A cadet case is part
 * of the cadet's training record; a staff case is part of the establishment
 * record. Neither register lists the other's cases or offers its people.
 */
export default async function DisciplineRegister({ view }: { view: DisciplineView }) {
  const user = await requirePermission("discipline.read");
  const isCadet = view === "cadets";
  const scope = isCadet ? { traineeId: { not: null } } : { staffId: { not: null } };

  const [cases, people, cadetOpen, staffOpen] = await Promise.all([
    prisma.disciplinaryCase.findMany({
      where: scope,
      orderBy: [{ status: "asc" }, { openedAt: "desc" }],
      include: {
        trainee: { select: { fullName: true, admissionNo: true, chestNo: true, batch: { select: { code: true } } } },
        staff: { select: { fullName: true, employeeCode: true } },
      },
    }),
    isCadet
      ? prisma.trainee.findMany({
          where: { status: "IN_TRAINING" },
          orderBy: [{ batchId: "asc" }, { chestNo: "asc" }],
          select: { id: true, fullName: true, admissionNo: true, chestNo: true, batch: { select: { code: true } } },
        })
      : prisma.staff.findMany({
          where: { status: "ACTIVE" },
          orderBy: { fullName: "asc" },
          select: { id: true, fullName: true, employeeCode: true },
        }),
    prisma.disciplinaryCase.count({ where: { traineeId: { not: null }, status: { not: "CLOSED" } } }),
    prisma.disciplinaryCase.count({ where: { staffId: { not: null }, status: { not: "CLOSED" } } }),
  ]);

  const open = cases.filter((record) => record.status !== "CLOSED").length;
  const closed = cases.filter((record) => record.status === "CLOSED").length;

  return (
    <div>
      <PageHeader
        kicker={isCadet ? "Module D · Cadet discipline (restricted)" : "Module D · Staff discipline (restricted)"}
        title={isCadet ? "Cadet disciplinary cases" : "Staff disciplinary cases"}
        description={
          isCadet
            ? "Case register for cadets only, with a numbered file per incident, enquiry status and recorded outcome. Cadet cases never appear in the staff file."
            : "Case register for staff members only, kept apart from cadet discipline. Only the Principal and administrative officer may open or close a case."
        }
      />

      <nav className="tabs" aria-label="Disciplinary register">
        <Link href="/discipline" className={`tab ${isCadet ? "active" : ""}`}>
          Cadet cases ({cadetOpen})
        </Link>
        <Link href="/discipline/staff" className={`tab ${!isCadet ? "active" : ""}`}>
          Staff cases ({staffOpen})
        </Link>
      </nav>

      <div className="alert alert-error" style={{ marginBottom: "0.9rem" }}>
        <ShieldAlert size={16} /> Confidential. Case records form part of the {isCadet ? "cadet's" : "staff member's"} service
        file and are audited on every change.
      </div>

      <div className="stat-grid">
        <Stat label="Total cases" value={cases.length} hint="All years on file" />
        <Stat label="Open" value={open} tone={open > 0 ? "warn" : "good"} hint="Under enquiry or pending" />
        <Stat label="Closed" value={closed} tone="good" hint="Outcome recorded" />
      </div>

      {can(user, "discipline.write") && (
        <div className="grid-2" style={{ marginBottom: "1rem" }}>
          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>{isCadet ? "Open a cadet case" : "Open a staff case"}</h2>
            <ActionForm action={openCase} submitLabel="Open case" resetOnSuccess={false}>
              <div className="field">
                <label>{isCadet ? "Cadet" : "Staff member"}</label>
                <select name={isCadet ? "traineeId" : "staffId"} className="select" defaultValue="">
                  <option value="">— none —</option>
                  {isCadet
                    ? people.map((person) => {
                        const trainee = person as {
                          id: string;
                          fullName: string;
                          chestNo: string;
                          batch: { code: string } | null;
                        };
                        return (
                          <option key={trainee.id} value={trainee.id}>
                            Chest {trainee.chestNo} · {trainee.batch?.code ?? "—"} — {trainee.fullName}
                          </option>
                        );
                      })
                    : people.map((person) => {
                        const member = person as { id: string; fullName: string; employeeCode: string };
                        return (
                          <option key={member.id} value={member.id}>
                            {member.fullName} — {member.employeeCode}
                          </option>
                        );
                      })}
                </select>
              </div>
              <div className="field">
                <label>Category</label>
                <select name="category" className="select" defaultValue="CONDUCT">
                  {["CONDUCT", "ABSENCE", "INDISCIPLINE", "PERFORMANCE", "OTHER"].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>
                  Incident description <span className="req">*</span>
                </label>
                <textarea name="description" className="textarea" rows={3} required minLength={10} placeholder="What happened, when and where." />
              </div>
            </ActionForm>
          </section>

          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Update a case</h2>
            <ActionForm action={closeCase} submitLabel="Update case" resetOnSuccess={false}>
              <div className="field">
                <label>Case</label>
                <select name="id" className="select" required defaultValue={cases.find((record) => record.status !== "CLOSED")?.id ?? ""}>
                  {cases.map((record) => (
                    <option key={record.id} value={record.id}>
                      {record.caseNo} — {record.trainee ? `Chest ${record.trainee.chestNo} · ${record.trainee.fullName}` : (record.staff?.fullName ?? "—")} ({record.status})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Status</label>
                <select name="status" className="select" defaultValue="ENQUIRY">
                  <option value="OPEN">OPEN</option>
                  <option value="ENQUIRY">UNDER ENQUIRY</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </div>
              <div className="field">
                <label>Finding / action taken</label>
                <textarea name="note" className="textarea" rows={3} placeholder="Required when closing the case." />
              </div>
            </ActionForm>
          </section>
        </div>
      )}

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>{isCadet ? "Cadet case register" : "Staff case register"}</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Case no.</th>
                <th>{isCadet ? "Cadet" : "Staff member"}</th>
                <th>Category</th>
                <th>Opened</th>
                <th>Status</th>
                <th>Outcome</th>
                <th>Opened by</th>
              </tr>
            </thead>
            <tbody>
              {cases.length === 0 ? (
                <EmptyRow colSpan={7} message={`No ${isCadet ? "cadet" : "staff"} disciplinary cases on record.`} />
              ) : (
                cases.map((record) => (
                  <tr key={record.id}>
                    <td className="nowrap cell-strong">{record.caseNo}</td>
                    <td>
                      <span className="cell-strong">{record.trainee?.fullName ?? record.staff?.fullName ?? "—"}</span>
                      <span className="cell-sub">
                        {record.trainee ? `Chest ${record.trainee.chestNo} · ${record.trainee.batch?.code ?? "—"}` : (record.staff?.employeeCode ?? "")}
                      </span>
                    </td>
                    <td>
                      <span className="badge badge-grey">{record.category}</span>
                    </td>
                    <td className="nowrap">{formatDate(record.openedAt)}</td>
                    <td>
                      <span className={record.status === "CLOSED" ? "badge badge-green" : "badge badge-gold"}>{record.status}</span>
                    </td>
                    <td className="small" style={{ maxWidth: 320 }}>
                      {record.outcome ?? record.description}
                    </td>
                    <td className="small">{record.openedByName ?? "—"}</td>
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
