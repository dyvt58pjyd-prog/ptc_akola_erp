import Link from "next/link";
import { CircleSlash, Printer, Ticket } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can, isCommandAuthority } from "@/lib/auth";
import { EmptyRow, FilterBar, PageHeader, Pagination, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import { issueGatePass, revokeGatePass } from "@/app/actions/gatepass";
import { formatDateTime, toDateTimeInputIST } from "@/lib/format";
import { GATE_PASS_STATE, gatePassState, gatePassStateLabel, gatePassWindow } from "@/lib/gatepass";
import { getLocale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;
const FILTERS = ["all", "active", "expired", "revoked"] as const;
type Filter = (typeof FILTERS)[number];

export default async function OutpassesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const user = await requirePermission("outpass.read");
  const locale = await getLocale();
  const canIssue = can(user, "outpass.issue") && isCommandAuthority(user);

  const filter: Filter = FILTERS.includes(params.status as Filter) ? (params.status as Filter) : "all";
  const q = (params.q ?? "").trim();
  const page = Math.max(1, Number(params.page) || 1);
  const now = new Date();

  const stateWhere =
    filter === "active"
      ? { status: "ISSUED", toAt: { gt: now } }
      : filter === "expired"
        ? { status: "ISSUED", toAt: { lte: now } }
        : filter === "revoked"
          ? { status: "REVOKED" }
          : {};

  const searchWhere = q
    ? {
        OR: [
          { passNo: { contains: q } },
          { trainee: { fullName: { contains: q } } },
          { trainee: { chestNo: { contains: q } } },
        ],
      }
    : {};

  const where = { ...stateWhere, ...searchWhere };

  const [total, passes, activeCount, expiredCount, revokedCount, trainees, nextNo] = await Promise.all([
    prisma.gatePass.count({ where }),
    prisma.gatePass.findMany({
      where,
      orderBy: [{ issuedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        trainee: {
          select: { fullName: true, chestNo: true, admissionNo: true, batch: { select: { number: true, code: true } } },
        },
      },
    }),
    prisma.gatePass.count({ where: { status: "ISSUED", toAt: { gt: now } } }),
    prisma.gatePass.count({ where: { status: "ISSUED", toAt: { lte: now } } }),
    prisma.gatePass.count({ where: { status: "REVOKED" } }),
    prisma.trainee.findMany({
      where: { status: "IN_TRAINING" },
      orderBy: [{ batchId: "asc" }, { chestNo: "asc" }],
      take: 300,
      select: { id: true, fullName: true, chestNo: true, admissionNo: true, batch: { select: { number: true, code: true } } },
    }),
    prisma.gatePass.count(),
  ]);

  const defaultFrom = toDateTimeInputIST(new Date(now.getTime() + 30 * 60 * 1000));
  const defaultTo = toDateTimeInputIST(new Date(now.getTime() + 6 * 3600 * 1000));

  return (
    <div>
      <PageHeader
        kicker="Module G · Outpass"
        title="Gate pass register"
        description="Gate passes are issued independently of leave, by the Principal or Vice Principal only. A pass expires by itself at its return time and stays in this register as a record."
      />

      <div className="stat-grid">
        <Stat label="Active passes" value={activeCount} hint="With the cadet now" tone={activeCount > 0 ? "warn" : "good"} icon={<Ticket size={17} />} />
        <Stat label="Expired passes" value={expiredCount} hint="Kept in the register" tone="bad" />
        <Stat label="Revoked passes" value={revokedCount} hint="Withdrawn before return" />
        <Stat label="Passes on record" value={nextNo} hint="All time" />
      </div>

      {canIssue ? (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <div className="card-head">
            <div>
              <h2>Issue a gate pass</h2>
              <p className="muted small">
                Issued in the name of one cadet for a fixed window. The pass carries the cadet&apos;s photograph and expires at
                the return time shown.
              </p>
            </div>
            <span className="badge badge-gold">Principal / Vice Principal</span>
          </div>

          <ActionForm action={issueGatePass} submitLabel="Issue gate pass">
            <div className="row-2">
              <div className="field">
                <label>
                  Cadet <span className="req">*</span>
                </label>
                <select name="traineeId" className="select" required defaultValue="">
                  <option value="" disabled>
                    Select a cadet by chest number
                  </option>
                  {trainees.map((trainee) => (
                    <option key={trainee.id} value={trainee.id}>
                      Chest {trainee.chestNo} · {trainee.batch ? (trainee.batch.number ? `Batch ${trainee.batch.number}` : trainee.batch.code) : "No batch"} —{" "}
                      {trainee.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>
                  Destination <span className="req">*</span>
                </label>
                <input name="destination" className="input" required minLength={2} maxLength={160} placeholder="e.g. District Police Office, Akola" />
              </div>
            </div>

            <div className="field">
              <label>
                Purpose <span className="req">*</span>
              </label>
              <input name="purpose" className="input" required minLength={5} maxLength={300} placeholder="e.g. Appearance before the recruitment board" />
            </div>

            <div className="row-2">
              <div className="field">
                <label>
                  Leave the centre at <span className="req">*</span>
                </label>
                <input name="fromAt" type="datetime-local" className="input" required defaultValue={defaultFrom} />
              </div>
              <div className="field">
                <label>
                  Return to the centre by <span className="req">*</span>
                </label>
                <input name="toAt" type="datetime-local" className="input" required defaultValue={defaultTo} />
              </div>
            </div>

            <div className="field">
              <label>Remarks (optional)</label>
              <input name="remarks" className="input" maxLength={300} placeholder="Escort, vehicle or contact details" />
            </div>
          </ActionForm>
        </section>
      ) : (
        <div className="alert alert-info">
          <Ticket size={16} /> Gate passes are issued and revoked only by the Principal or the Vice Principal. You can read and
          print the register.
        </div>
      )}

      <section className="card">
        <FilterBar
          action="/outpasses"
          exportRegister="outpasses"
          placeholder="Search pass number, cadet name or chest number…"
          value={q}
          selects={[
            {
              name: "status",
              label: "All passes",
              value: filter === "all" ? "" : filter,
              options: [
                { value: "active", label: "Active" },
                { value: "expired", label: "Expired" },
                { value: "revoked", label: "Revoked" },
              ],
            },
          ]}
        />

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Pass number</th>
                <th>Cadet</th>
                <th>Valid window</th>
                <th>Issued</th>
                <th>Status</th>
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {passes.length === 0 ? (
                <EmptyRow colSpan={6} message="No gate passes match this filter." />
              ) : (
                passes.map((pass) => {
                  const state = gatePassState(pass, now);
                  return (
                    <tr key={pass.id}>
                      <td>
                        <code className="cell-strong">{pass.passNo}</code>
                      </td>
                      <td>
                        <span className="cell-strong">{pass.trainee.fullName}</span>
                        <span className="cell-sub">
                          Chest {pass.trainee.chestNo} · {pass.trainee.batch ? (pass.trainee.batch.number ? `Batch ${pass.trainee.batch.number}` : pass.trainee.batch.code) : "—"}
                        </span>
                      </td>
                      <td className="nowrap small">{gatePassWindow(pass.fromAt, pass.toAt)}</td>
                      <td className="small">
                        <span>{pass.issuedByName}</span>
                        <span className="cell-sub">{formatDateTime(pass.issuedAt)}</span>
                      </td>
                      <td>
                        <span className={`badge ${GATE_PASS_STATE[state].badge}`}>{gatePassStateLabel(locale, state)}</span>
                        {state === "REVOKED" && pass.revokedReason && <span className="cell-sub">{pass.revokedReason}</span>}
                      </td>
                      <td className="right">
                        <span className="inline" style={{ justifyContent: "flex-end" }}>
                          <Link href={`/gate-pass/${pass.id}`} className="btn btn-outline btn-sm">
                            <Printer size={12} /> Print
                          </Link>
                          {canIssue && state === "ACTIVE" && (
                            <RecordAction
                              action={revokeGatePass}
                              fields={{ id: pass.id }}
                              label="Revoke"
                              withNote
                              noteRequired
                              noteLabel="Reason for revoking"
                            />
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <Pagination basePath="/outpasses" page={page} pageSize={PAGE_SIZE} total={total} params={{ status: filter === "all" ? undefined : filter, q }} />
      </section>

      <p className="tiny muted" style={{ marginTop: "0.7rem" }}>
        <CircleSlash size={12} /> Expired and revoked passes are never deleted: the register is the record of every movement out of
        the centre.
      </p>
    </div>
  );
}
