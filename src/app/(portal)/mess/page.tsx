import { UtensilsCrossed } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { upsertMessMenu } from "@/app/actions/office";
import { formatDate, istToday, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

const MEALS = ["BREAKFAST", "LUNCH", "DINNER"] as const;

export default async function MessPage() {
  const user = await requirePermission("mess.read");

  const today = istToday();
  const horizon = new Date(today.getTime() + 14 * 86_400_000);
  const menus = await prisma.messMenu.findMany({
    where: { menuDate: { gte: today, lte: horizon } },
    orderBy: [{ menuDate: "asc" }, { meal: "asc" }],
  });

  const days = Array.from(new Set(menus.map((menu) => menu.menuDate.toISOString().slice(0, 10))));
  const planned = menus.length;
  const todayMenus = menus.filter((menu) => menu.menuDate.getTime() === today.getTime());
  const headcount = todayMenus[0]?.headcount ?? 0;

  return (
    <div>
      <PageHeader
        kicker="Module H · Hostel & mess"
        title="Mess menu and headcount"
        description="Rolling fourteen-day menu with the number of covers expected. Saving a menu for a date and meal that already exists replaces it."
      />

      <div className="stat-grid">
        <Stat label="Days planned" value={days.length} hint="Next fourteen days" icon={<UtensilsCrossed size={17} />} />
        <Stat label="Meals planned" value={planned} hint="Breakfast, lunch and dinner" />
        <Stat label="Covers today" value={headcount || "—"} hint="Headcount for today" />
        <Stat label="Meals today" value={todayMenus.length} hint={todayMenus.length === 3 ? "All meals planned" : "Some meals missing"} tone={todayMenus.length === 3 ? "good" : "warn"} />
      </div>

      {can(user, "mess.manage") && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Plan a meal</h2>
          <ActionForm action={upsertMessMenu} submitLabel="Save menu">
            <div className="row-3">
              <div className="field">
                <label>
                  Date <span className="req">*</span>
                </label>
                <input name="menuDate" type="date" className="input" required defaultValue={toDateInput(today)} />
              </div>
              <div className="field">
                <label>Meal</label>
                <select name="meal" className="select" defaultValue="LUNCH">
                  {MEALS.map((meal) => (
                    <option key={meal} value={meal}>
                      {meal}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Covers</label>
                <input name="headcount" type="number" min={0} max={2000} className="input" defaultValue={96} />
              </div>
            </div>
            <div className="field">
              <label>
                Items served <span className="req">*</span>
              </label>
              <input name="items" className="input" required placeholder="Rice, chapati, dal, seasonal vegetable, salad" />
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Menu board</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                {MEALS.map((meal) => (
                  <th key={meal}>{meal}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.length === 0 ? (
                <tr>
                  <td colSpan={4} className="empty">
                    No menus planned. Use the form above to publish the first one.
                  </td>
                </tr>
              ) : (
                days.map((day) => {
                  const forDay = menus.filter((menu) => menu.menuDate.toISOString().slice(0, 10) === day);
                  return (
                    <tr key={day}>
                      <td className="nowrap cell-strong">{formatDate(new Date(`${day}T00:00:00.000Z`))}</td>
                      {MEALS.map((meal) => {
                        const menu = forDay.find((entry) => entry.meal === meal);
                        return (
                          <td key={meal} className="small" style={{ maxWidth: 260 }}>
                            {menu ? (
                              <>
                                {menu.items}
                                <span className="cell-sub">{menu.headcount} covers</span>
                              </>
                            ) : (
                              <span className="badge badge-grey">NOT PLANNED</span>
                            )}
                          </td>
                        );
                      })}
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
