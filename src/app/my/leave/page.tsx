import Link from "next/link";
import { Ticket } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireTrainee } from "@/lib/auth";
import { EmptyRow, PageHeader } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { applyOwnLeave } from "@/app/actions/self";
import { formatDate, formatDateTime, istToday, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

const TYPES = [
  { value: "CASUAL", label: "Casual leave" },
  { value: "MEDICAL", label: "Medical leave" },
  { value: "SPECIAL", label: "Special leave" },
];

export default async function MyLeavePage() {
  const { trainee } = await requireTrainee();

  const applications = await prisma.leaveApplication.findMany({
    where: { traineeId: trainee.id },
    orderBy: { createdAt: "desc" },
    take: 30,
  });

  return (
    <div>
      <PageHeader
        kicker={`Chest no. ${trainee.chestNo} · ${trainee.admissionNo}`}
        title="Leave"
        description="Submit your own leave application here. The Principal or Vice Principal sanctions cadet leave. A gate pass for the journey out of the centre is issued separately by the same office."
        actions={
          <Link href="/my/outpasses" className="btn btn-outline btn-sm">
            <Ticket size={13} /> My gate passes
          </Link>
        }
      />

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.7rem" }}>New application</h2>
        <ActionForm action={applyOwnLeave} submitLabel="Submit application">
          <div className="row-3">
            <div className="field">
              <label>
                Type <span className="req">*</span>
              </label>
              <select name="leaveType" className="select" required defaultValue="CASUAL">
                {TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>
                From <span className="req">*</span>
              </label>
              <input name="fromDate" type="date" className="input" required min={toDateInput(istToday())} />
            </div>
            <div className="field">
              <label>
                To <span className="req">*</span>
              </label>
              <input name="toDate" type="date" className="input" required min={toDateInput(istToday())} />
            </div>
          </div>
          <div className="field">
            <label>
              Reason <span className="req">*</span>
            </label>
            <input name="reason" className="input" required minLength={5} maxLength={300} placeholder="Where you are going and why" />
          </div>
        </ActionForm>
      </section>

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>My applications</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Type</th>
                <th>Period</th>
                <th>Days</th>
                <th>Reason</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {applications.length === 0 ? (
                <EmptyRow colSpan={5} message="You have not applied for leave yet." />
              ) : (
                applications.map((application) => (
                  <tr key={application.id}>
                    <td>
                      <span className="badge badge-navy">{application.leaveType}</span>
                    </td>
                    <td className="nowrap">
                      {formatDate(application.fromDate)} – {formatDate(application.toDate)}
                    </td>
                    <td>{application.days}</td>
                    <td className="small" style={{ maxWidth: 260 }}>
                      {application.reason}
                      {application.decidedByName && (
                        <span className="cell-sub">
                          {application.status.toLowerCase()} by {application.decidedByName} · {formatDateTime(application.decidedAt)}
                        </span>
                      )}
                      {application.decisionNote && <span className="cell-sub">Remark: {application.decisionNote}</span>}
                    </td>
                    <td>
                      <span
                        className={
                          application.status === "APPROVED"
                            ? "badge badge-green"
                            : application.status === "REJECTED"
                              ? "badge badge-red"
                              : "badge badge-gold"
                        }
                      >
                        {application.status}
                      </span>
                    </td>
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
