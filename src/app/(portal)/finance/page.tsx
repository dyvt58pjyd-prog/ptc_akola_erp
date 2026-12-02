import { Wallet } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import { addExpense, decideExpense } from "@/app/actions/office";
import { formatDate, formatINR, istToday, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function FinancePage() {
  const user = await requirePermission("finance.read");

  const [heads, expenses] = await Promise.all([
    prisma.budgetHead.findMany({
      orderBy: { code: "asc" },
      include: { expenses: { select: { amountPaise: true, status: true } } },
    }),
    prisma.expense.findMany({
      orderBy: [{ status: "asc" }, { expenseDate: "desc" }],
      take: 60,
      include: { head: { select: { code: true, name: true } } },
    }),
  ]);

  const committedOf = (head: (typeof heads)[number]) =>
    head.expenses.filter((expense) => expense.status !== "REJECTED").reduce((total, expense) => total + expense.amountPaise, 0);

  const allocated = heads.reduce((total, head) => total + head.allocatedPaise, 0);
  const committed = heads.reduce((total, head) => total + committedOf(head), 0);
  const pending = expenses.filter((expense) => expense.status === "PENDING");
  const pendingValue = pending.reduce((total, expense) => total + expense.amountPaise, 0);

  return (
    <div>
      <PageHeader
        kicker="Module $ · Finance"
        title="Budget and expenditure"
        description="Head-wise allocations, committed expenditure and a two-stage approval trail. Nothing is deleted: rejected and paid vouchers remain in the register."
      />

      <div className="stat-grid">
        <Stat label="Allocated" value={formatINR(allocated)} hint="Across all heads" icon={<Wallet size={17} />} />
        <Stat label="Committed" value={formatINR(committed)} hint={`${Math.round((committed / Math.max(allocated, 1)) * 100)}% of allocation`} tone={committed > allocated ? "bad" : "navy"} />
        <Stat label="Pending approval" value={formatINR(pendingValue)} hint={`${pending.length} vouchers`} tone={pending.length > 0 ? "warn" : "good"} />
        <Stat label="Vouchers" value={expenses.length} hint="Most recent 60" />
      </div>

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.8rem" }}>Budget heads</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Code</th>
                <th>Head</th>
                <th>Allocated</th>
                <th>Committed</th>
                <th>Balance</th>
                <th style={{ width: 200 }}>Utilisation</th>
              </tr>
            </thead>
            <tbody>
              {heads.map((head) => {
                const used = committedOf(head);
                const balance = head.allocatedPaise - used;
                const percent = Math.min(100, Math.round((used / Math.max(head.allocatedPaise, 1)) * 100));
                return (
                  <tr key={head.id}>
                    <td className="cell-strong">{head.code}</td>
                    <td>{head.name}</td>
                    <td className="nowrap">{formatINR(head.allocatedPaise)}</td>
                    <td className="nowrap">{formatINR(used)}</td>
                    <td className="nowrap">
                      <span className={balance < 0 ? "badge badge-red" : "badge badge-green"}>{formatINR(balance)}</span>
                    </td>
                    <td>
                      <div className="meter" aria-hidden>
                        <span style={{ width: `${percent}%`, background: percent >= 100 ? "var(--red)" : percent >= 80 ? "var(--gold)" : "var(--green)" }} />
                      </div>
                      <span className="tiny muted">{percent}% used</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {can(user, "finance.manage") && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Record expenditure</h2>
          <ActionForm action={addExpense} submitLabel="Record voucher">
            <div className="row-3">
              <div className="field">
                <label>
                  Budget head <span className="req">*</span>
                </label>
                <select name="headId" className="select" required defaultValue={heads[0]?.id ?? ""}>
                  {heads.map((head) => (
                    <option key={head.id} value={head.id}>
                      {head.code} — {head.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>
                  Date <span className="req">*</span>
                </label>
                <input name="expenseDate" type="date" className="input" required defaultValue={toDateInput(istToday())} />
              </div>
              <div className="field">
                <label>
                  Amount (₹) <span className="req">*</span>
                </label>
                <input name="amount" type="number" min={1} step="1" className="input" required placeholder="12500" />
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>
                  Vendor <span className="req">*</span>
                </label>
                <input name="vendor" className="input" required placeholder="Supplier or payee" />
              </div>
              <div className="field">
                <label>
                  Description <span className="req">*</span>
                </label>
                <input name="description" className="input" required placeholder="What was purchased" />
              </div>
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Voucher register</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                <th>Head</th>
                <th>Vendor</th>
                <th>Particulars</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Approved by</th>
                <th className="right">Action</th>
              </tr>
            </thead>
            <tbody>
              {expenses.length === 0 ? (
                <EmptyRow colSpan={8} message="No expenditure recorded." />
              ) : (
                expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td className="nowrap">{formatDate(expense.expenseDate)}</td>
                    <td className="nowrap small">{expense.head.code}</td>
                    <td className="small">{expense.vendor}</td>
                    <td className="small" style={{ maxWidth: 260 }}>
                      {expense.description}
                    </td>
                    <td className="nowrap cell-strong">{formatINR(expense.amountPaise)}</td>
                    <td>
                      <span
                        className={
                          expense.status === "PAID"
                            ? "badge badge-green"
                            : expense.status === "APPROVED"
                              ? "badge badge-navy"
                              : expense.status === "REJECTED"
                                ? "badge badge-red"
                                : "badge badge-gold"
                        }
                      >
                        {expense.status}
                      </span>
                    </td>
                    <td className="small">{expense.approvedByName ?? "—"}</td>
                    <td className="right">
                      {can(user, "finance.approve") && expense.status === "PENDING" && (
                        <span className="inline" style={{ justifyContent: "flex-end", gap: "0.35rem" }}>
                          <RecordAction action={decideExpense} fields={{ id: expense.id, decision: "APPROVED" }} label="Approve" variant="primary" />
                          <RecordAction action={decideExpense} fields={{ id: expense.id, decision: "REJECTED" }} label="Reject" confirmText="Reject this voucher?" />
                        </span>
                      )}
                      {can(user, "finance.approve") && expense.status === "APPROVED" && (
                        <RecordAction action={decideExpense} fields={{ id: expense.id, decision: "PAID" }} label="Mark paid" variant="accent" />
                      )}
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
