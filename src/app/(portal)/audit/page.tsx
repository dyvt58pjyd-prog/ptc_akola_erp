import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { EmptyRow, FilterBar, PageHeader, Pagination } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;

const TONES: Record<string, string> = {
  CREATE: "badge-green",
  ADMIT: "badge-green",
  LOGIN: "badge-grey",
  APPROVED: "badge-green",
  ACTIVATE: "badge-green",
  GRANT_PERMISSION: "badge-gold",
  GRANT_ROLE: "badge-gold",
  ALLOCATE: "badge-navy",
  MARK_ATTENDANCE: "badge-navy",
  REJECTED: "badge-red",
  DEACTIVATE: "badge-red",
  REVOKE_PERMISSION: "badge-red",
  REVOKE_ROLE: "badge-red",
  LOGIN_FAILED: "badge-red",
  CORRECT_ATTENDANCE: "badge-gold",
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const params = await searchParams;
  await requirePermission("audit.read");

  const q = (params.q ?? "").trim();
  const page = Math.max(1, Number(params.page) || 1);

  const where = q
    ? {
        OR: [
          { summary: { contains: q } },
          { actorName: { contains: q } },
          { action: { contains: q } },
          { entityType: { contains: q } },
          { capability: { contains: q } },
        ],
      }
    : {};

  const [total, entries] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);

  return (
    <div>
      <PageHeader
        kicker="Module A · Audit"
        title="Audit trail"
        description="Append-only record of every mutation, approval, permission change and sensitive action. No update or delete path exists for these rows in the application."
      />

      <section className="card">
        <FilterBar action="/audit" placeholder="Search actor, action, entity or summary…" value={q} exportRegister="audit" />

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>When</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Summary</th>
                <th>Capability</th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <EmptyRow colSpan={6} message="No audit entries match this search." />
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="nowrap tiny">{formatDateTime(entry.createdAt)}</td>
                    <td>{entry.actorName ?? "system"}</td>
                    <td>
                      <span className={`badge ${TONES[entry.action] ?? "badge-grey"}`}>{entry.action}</span>
                    </td>
                    <td>
                      <code>{entry.entityType}</code>
                    </td>
                    <td>
                      {entry.summary ?? "—"}
                      {entry.reason && <span className="cell-sub">Reason: {entry.reason}</span>}
                    </td>
                    <td className="tiny muted">{entry.capability ?? "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination basePath="/audit" page={page} pageSize={PAGE_SIZE} total={total} params={{ q }} />
      </section>
    </div>
  );
}
