import Link from "next/link";
import { BookOpen, Printer } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { addRegisterEntry } from "@/app/actions/office";
import { formatDate, istToday, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DocumentsPage({
  searchParams,
}: {
  searchParams: Promise<{ direction?: string }>;
}) {
  const user = await requirePermission("document.read");
  const { direction } = await searchParams;
  const filter = direction === "INWARD" || direction === "OUTWARD" ? direction : undefined;

  const [entries, inward, outward] = await Promise.all([
    prisma.registerEntry.findMany({
      where: filter ? { direction: filter } : {},
      orderBy: { entryDate: "desc" },
      take: 100,
    }),
    prisma.registerEntry.count({ where: { direction: "INWARD" } }),
    prisma.registerEntry.count({ where: { direction: "OUTWARD" } }),
  ]);

  return (
    <div>
      <PageHeader
        kicker="Module R · Record room"
        title="Inward & outward register"
        description="Every dak received or despatched is numbered, dated and traceable. Numbers are unique across the institution."
      />

      <div className="stat-grid">
        <Stat label="Inward" value={inward} hint="Letters received" icon={<BookOpen size={17} />} />
        <Stat label="Outward" value={outward} hint="Letters despatched" />
        <Stat label="Shown" value={entries.length} hint={filter ? `Filtered: ${filter.toLowerCase()}` : "Most recent entries"} />
      </div>

      {can(user, "document.manage") && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Register correspondence</h2>
          <ActionForm action={addRegisterEntry} submitLabel="Register entry" resetOnSuccess={false}>
            <div className="row-3">
              <div className="field">
                <label>Direction</label>
                <select name="direction" className="select" defaultValue="INWARD">
                  <option value="INWARD">INWARD</option>
                  <option value="OUTWARD">OUTWARD</option>
                </select>
              </div>
              <div className="field">
                <label>
                  Register number <span className="req">*</span>
                </label>
                <input name="number" className="input" required placeholder="PTC/IN/2026/105" />
              </div>
              <div className="field">
                <label>
                  Date <span className="req">*</span>
                </label>
                <input name="entryDate" type="date" className="input" required defaultValue={toDateInput(istToday())} />
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>
                  From / to <span className="req">*</span>
                </label>
                <input name="party" className="input" required placeholder="Office of the Director General of Police" />
              </div>
              <div className="field">
                <label>
                  Subject <span className="req">*</span>
                </label>
                <input name="subject" className="input" required placeholder="Subject of the communication" />
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>File reference</label>
                <input name="fileRef" className="input" placeholder="e.g. TRG/2026/14" />
              </div>
              <div className="field">
                <label>Remarks</label>
                <input name="remarks" className="input" placeholder="Action taken, remarks" />
              </div>
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Register</h2>
          <div className="inline">
            <Link href="/documents" className={`btn btn-sm ${!filter ? "btn-primary" : "btn-outline"}`}>
              All
            </Link>
            <Link href="/documents?direction=INWARD" className={`btn btn-sm ${filter === "INWARD" ? "btn-primary" : "btn-outline"}`}>
              Inward
            </Link>
            <Link href="/documents?direction=OUTWARD" className={`btn btn-sm ${filter === "OUTWARD" ? "btn-primary" : "btn-outline"}`}>
              Outward
            </Link>
            <Link
              href={filter ? `/documents/print?direction=${filter}` : "/documents/print"}
              className="btn btn-outline btn-sm"
            >
              <Printer size={13} /> Print register
            </Link>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Number</th>
                <th>Direction</th>
                <th>Date</th>
                <th>From / to</th>
                <th>Subject</th>
                <th>File ref.</th>
                <th>Registered by</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <EmptyRow colSpan={7} message="No correspondence registered." />
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="nowrap cell-strong">{entry.number}</td>
                    <td>
                      <span className={entry.direction === "INWARD" ? "badge badge-navy" : "badge badge-gold"}>{entry.direction}</span>
                    </td>
                    <td className="nowrap">{formatDate(entry.entryDate)}</td>
                    <td className="small">{entry.party}</td>
                    <td>
                      <span className="cell-strong">{entry.subject}</span>
                      {entry.remarks && <span className="cell-sub">{entry.remarks}</span>}
                    </td>
                    <td className="small">{entry.fileRef ?? "—"}</td>
                    <td className="small">{entry.createdBy ?? "—"}</td>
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
