import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { addItem, addStockEntry } from "@/app/actions/facilities";
import { formatDateTime, stockBalance } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function StoresPage() {
  const user = await requirePermission("stores.read");
  const canManage = can(user, "stores.manage");

  const [items, movements] = await Promise.all([
    prisma.item.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      include: { entries: { select: { type: true, quantity: true } } },
    }),
    prisma.stockEntry.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      include: { item: { select: { name: true, unit: true, code: true } } },
    }),
  ]);

  const withBalance = items.map((item) => ({ ...item, balance: stockBalance(item.entries) }));
  const low = withBalance.filter((item) => item.balance <= item.minQty);
  const units = withBalance.reduce((total, item) => total + Math.max(0, item.balance), 0);

  return (
    <div>
      <PageHeader
        kicker="Module J · Stores"
        title="Stores and stock register"
        description="Every quantity change is an appended ledger entry. Balances are derived, never typed over, so each figure can be reconstructed from its movements."
      />

      <div className="stat-grid">
        <Stat label="Items" value={withBalance.length} hint="Active stock items" />
        <Stat label="Units in stock" value={units} hint="Sum of positive balances" />
        <Stat label="Below minimum" value={low.length} hint="Needs replenishment" tone={low.length > 0 ? "warn" : "good"} />
        <Stat label="Movements" value={withBalance.reduce((total, item) => total + item.entries.length, 0)} hint="Ledger entries" />
      </div>

      {canManage && (
        <div className="grid-2" style={{ marginBottom: "1rem" }}>
          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Add item</h2>
            <ActionForm action={addItem} submitLabel="Create item">
              <div className="row-2">
                <div className="field">
                  <label>
                    Item code <span className="req">*</span>
                  </label>
                  <input name="code" className="input" required placeholder="UNI-CAP" />
                </div>
                <div className="field">
                  <label>
                    Name <span className="req">*</span>
                  </label>
                  <input name="name" className="input" required placeholder="Uniform Cap" />
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>Category</label>
                  <select name="category" className="select" defaultValue="GENERAL">
                    {["UNIFORM", "TRAINING", "GENERAL", "FURNITURE", "IT_ASSET"].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Unit</label>
                  <select name="unit" className="select" defaultValue="NOS">
                    {["NOS", "PAIR", "SET", "KG", "LITRE"].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>Minimum level</label>
                  <input name="minQty" type="number" min={0} defaultValue={10} className="input" />
                </div>
                <div className="field">
                  <label>Opening quantity</label>
                  <input name="openingQty" type="number" min={0} defaultValue={0} className="input" />
                </div>
              </div>
            </ActionForm>
          </section>

          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Post stock movement</h2>
            <p className="muted small" style={{ marginBottom: "0.6rem" }}>
              Issuing stock is checked against the live balance and requires the issue capability.
            </p>
            <ActionForm action={addStockEntry} submitLabel="Post entry">
              <div className="row-2">
                <div className="field">
                  <label>
                    Item <span className="req">*</span>
                  </label>
                  <select name="itemId" className="select" required defaultValue="">
                    <option value="" disabled>
                      Select an item
                    </option>
                    {withBalance.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.balance} {item.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Movement</label>
                  <select name="type" className="select" defaultValue="IN">
                    <option value="IN">IN — receipt</option>
                    <option value="OUT">OUT — issue</option>
                    <option value="ADJUST">ADJUST — correction</option>
                  </select>
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>
                    Quantity <span className="req">*</span>
                  </label>
                  <input name="quantity" type="number" min={1} className="input" required />
                </div>
                <div className="field">
                  <label>Reference</label>
                  <input name="reference" className="input" placeholder="Bill / indent no." />
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>Issued to type</label>
                  <select name="issuedToType" className="select" defaultValue="">
                    <option value="">— not an issue —</option>
                    <option value="TRAINEE">Trainee</option>
                    <option value="STAFF">Staff</option>
                    <option value="DEPARTMENT">Department</option>
                  </select>
                </div>
                <div className="field">
                  <label>Recipient</label>
                  <input name="issuedToName" className="input" placeholder="Name / department" />
                </div>
              </div>
              <div className="field">
                <label>Note</label>
                <input name="note" className="input" placeholder="Optional remark" />
              </div>
            </ActionForm>
          </section>
        </div>
      )}

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.8rem" }}>Stock balances</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Code</th>
                <th>Item</th>
                <th>Category</th>
                <th>Balance</th>
                <th>Minimum</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {withBalance.length === 0 ? (
                <EmptyRow colSpan={6} message="No items in the stock register yet." />
              ) : (
                withBalance.map((item) => (
                  <tr key={item.id}>
                    <td className="nowrap">
                      <code>{item.code}</code>
                    </td>
                    <td className="cell-strong">{item.name}</td>
                    <td>{item.category}</td>
                    <td>
                      {item.balance} {item.unit}
                    </td>
                    <td>{item.minQty}</td>
                    <td>
                      <span
                        className={
                          item.balance <= 0 ? "badge badge-red" : item.balance <= item.minQty ? "badge badge-gold" : "badge badge-green"
                        }
                      >
                        {item.balance <= 0 ? "OUT OF STOCK" : item.balance <= item.minQty ? "LOW" : "IN STOCK"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Recent movements</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>When</th>
                <th>Item</th>
                <th>Movement</th>
                <th>Qty</th>
                <th>Reference</th>
                <th>Issued to</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {movements.length === 0 ? (
                <EmptyRow colSpan={7} message="No stock movements recorded." />
              ) : (
                movements.map((entry) => (
                  <tr key={entry.id}>
                    <td className="nowrap tiny">{formatDateTime(entry.createdAt)}</td>
                    <td>{entry.item.name}</td>
                    <td>
                      <span className={entry.type === "IN" ? "badge badge-green" : entry.type === "OUT" ? "badge badge-navy" : "badge badge-gold"}>
                        {entry.type}
                      </span>
                    </td>
                    <td>
                      {entry.quantity} {entry.item.unit}
                    </td>
                    <td>{entry.reference ?? "—"}</td>
                    <td>{entry.issuedToName ?? "—"}</td>
                    <td className="small">{entry.createdBy ?? "system"}</td>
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
