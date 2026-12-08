import { Upload, Users, Boxes, Wallet, AlertTriangle } from "lucide-react";
import { can, requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { importSpreadsheet } from "@/app/actions/import";

export const dynamic = "force-dynamic";

/**
 * Bulk import screen. Each card is one spreadsheet shape; the action validates
 * every row before writing any of them.
 */
const KINDS = [
  {
    kind: "trainees",
    permission: "trainee.create",
    title: "Cadet roster",
    icon: Users,
    columns: "chestNo, fullName, dateOfBirth, gender, mobile, district, unit, education, batch",
    sample: "1,SHARMA RAHUL,2001-04-12,MALE,9822000011,Akola,SRPF Gr.12,B.A.,70",
    note: "The batch may be its code, its number or its name. Refuses a chest number that already exists in that batch, a duplicate mobile, and a malformed date.",
  },
  {
    kind: "items",
    permission: "stores.manage",
    title: "Store items",
    icon: Boxes,
    columns: "code, name, category, unit, minQty",
    sample: "UNI-001,Olive green uniform set,UNIFORM,SET,25",
    note: "Codes are upper-cased. An existing code is refused, never overwritten.",
  },
  {
    kind: "budget",
    permission: "finance.manage",
    title: "Budget heads",
    icon: Wallet,
    columns: "code, name, allocated",
    sample: "TRAV-2026,Training travel,250000",
    note: "The allocated amount is in rupees; it is stored as paise.",
  },
] as const;

export default async function ImportPage() {
  const user = await requireUser();
  const available = KINDS.filter((entry) => can(user, entry.permission));

  return (
    <div>
      <PageHeader
        kicker="Module A · Migration"
        title="Import from a spreadsheet"
        description="Bring an existing register into the ERP in one pass. Every row is validated first: if any row is wrong, nothing is written."
      />

      <div className="alert alert-info">
        <Upload size={15} /> Save the sheet as CSV (Excel: <em>Save as → CSV UTF-8</em>), paste the rows
        below or choose the file. The first row must be the column names.
      </div>

      {available.length === 0 && (
        <div className="alert alert-error">
          <AlertTriangle size={15} /> Your account does not hold a capability that allows an import.
        </div>
      )}

      <div className="grid-2" style={{ alignItems: "start" }}>
        {available.map((entry) => {
          const Icon = entry.icon;
          return (
            <section className="card" key={entry.kind}>
              <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.5rem" }}>
                <Icon size={16} /> {entry.title}
              </h2>
              <p className="tiny muted" style={{ marginBottom: "0.4rem" }}>
                Columns: <code>{entry.columns}</code>
              </p>
              <p className="tiny muted" style={{ marginBottom: "0.7rem" }}>
                {entry.note}
              </p>

              <ActionForm action={importSpreadsheet} submitLabel={`Import ${entry.title.toLowerCase()}`}>
                <input type="hidden" name="kind" value={entry.kind} />
                <div className="field">
                  <label htmlFor={`file-${entry.kind}`}>CSV file</label>
                  <input id={`file-${entry.kind}`} name="file" type="file" accept=".csv,text/csv" className="input" />
                </div>
                <div className="field">
                  <label htmlFor={`csv-${entry.kind}`}>…or paste the rows</label>
                  <textarea
                    id={`csv-${entry.kind}`}
                    name="csv"
                    className="textarea"
                    rows={4}
                    spellCheck={false}
                    placeholder={`${entry.columns}\n${entry.sample}`}
                  />
                </div>
              </ActionForm>
            </section>
          );
        })}
      </div>
    </div>
  );
}
