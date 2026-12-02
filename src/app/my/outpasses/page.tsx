import Link from "next/link";
import { Ticket } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireTrainee } from "@/lib/auth";
import { EmptyRow, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { GATE_PASS_STATE, gatePassState, gatePassStateLabel, gatePassWindow } from "@/lib/gatepass";
import { getLocale, phrase } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function MyGatePassesPage() {
  const { trainee } = await requireTrainee();
  const locale = await getLocale();

  const passes = await prisma.gatePass.findMany({
    where: { traineeId: trainee.id },
    orderBy: { issuedAt: "desc" },
  });

  return (
    <div>
      <PageHeader
        kicker={`Chest no. ${trainee.chestNo} · ${trainee.admissionNo}`}
        title="My gate passes"
        description="Every gate pass issued to you, including expired and revoked ones. The pass is issued by the Principal or Vice Principal and expires at its return time; print it for the main gate."
      />

      <div className="alert alert-info">
        <Ticket size={15} /> {phrase(locale, "A gate pass is issued by the Principal or Vice Principal. Apply for leave separately; the pass is generated for the journey out of the centre.")}
      </div>

      <section className="card">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>{phrase(locale, "Pass number")}</th>
                <th>{phrase(locale, "Valid window")}</th>
                <th>{phrase(locale, "Issued by")}</th>
                <th>{phrase(locale, "Status")}</th>
                <th className="right">{phrase(locale, "Print")}</th>
              </tr>
            </thead>
            <tbody>
              {passes.length === 0 ? (
                <EmptyRow colSpan={5} message="No gate pass has been issued to you." />
              ) : (
                passes.map((pass) => {
                  const state = gatePassState(pass);
                  return (
                    <tr key={pass.id}>
                      <td>
                        <code className="cell-strong">{pass.passNo}</code>
                        <span className="cell-sub">{pass.destination}</span>
                      </td>
                      <td className="nowrap small">{gatePassWindow(pass.fromAt, pass.toAt)}</td>
                      <td className="small">
                        <span>{pass.issuedByName}</span>
                        <span className="cell-sub">{formatDateTime(pass.issuedAt)}</span>
                      </td>
                      <td>
                        <span className={`badge ${GATE_PASS_STATE[state].badge}`}>{gatePassStateLabel(locale, state)}</span>
                        {state === "ACTIVE" && (
                          <span className="cell-sub">{phrase(locale, "Expires")} {formatDateTime(pass.toAt)}</span>
                        )}
                        {state === "REVOKED" && pass.revokedReason && <span className="cell-sub">{pass.revokedReason}</span>}
                      </td>
                      <td className="right">
                        <Link href={`/gate-pass/${pass.id}`} className="btn btn-outline btn-sm">
                          {phrase(locale, "Print")}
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
