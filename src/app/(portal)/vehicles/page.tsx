import { Car } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { addVehicle, addFuelLog } from "@/app/actions/office";
import { daysUntil, formatDate, formatINR, istToday, toDateInput } from "@/lib/format";

export const dynamic = "force-dynamic";

function expiryBadge(date: Date | null) {
  const days = daysUntil(date);
  if (days === null) return <span className="badge badge-grey">—</span>;
  if (days < 0) return <span className="badge badge-red">EXPIRED {Math.abs(days)}d ago</span>;
  if (days <= 30) return <span className="badge badge-red">{days}d left</span>;
  if (days <= 60) return <span className="badge badge-gold">{days}d left</span>;
  return <span className="badge badge-green">{days}d left</span>;
}

export default async function VehiclesPage() {
  const user = await requirePermission("vehicle.read");

  const [vehicles, fuelLogs] = await Promise.all([
    prisma.vehicle.findMany({ orderBy: { registration: "asc" } }),
    prisma.fuelLog.findMany({
      orderBy: { filledAt: "desc" },
      take: 20,
      include: { vehicle: { select: { registration: true } } },
    }),
  ]);

  const expiring = vehicles.filter((vehicle) => {
    const insurance = daysUntil(vehicle.insuranceExpiry);
    const fitness = daysUntil(vehicle.fitnessExpiry);
    return (insurance !== null && insurance <= 30) || (fitness !== null && fitness <= 30);
  }).length;
  const fuelSpend = fuelLogs.reduce((total, log) => total + log.amountPaise, 0);

  return (
    <div>
      <PageHeader
        kicker="Module V · Transport"
        title="Vehicle register"
        description="Fleet particulars, driver details, insurance and fitness validity, and fuel consumption against the odometer."
      />

      <div className="stat-grid">
        <Stat label="Vehicles" value={vehicles.length} hint="On the institution's fleet" icon={<Car size={17} />} />
        <Stat label="Documents expiring" value={expiring} hint="Insurance or fitness within 30 days" tone={expiring > 0 ? "bad" : "good"} />
        <Stat label="Recent fuel" value={formatINR(fuelSpend)} hint="Last 20 fill-ups" />
        <Stat label="Fill-ups on record" value={fuelLogs.length} hint="Most recent entries" />
      </div>

      {can(user, "vehicle.manage") && (
        <div className="grid-2" style={{ marginBottom: "1rem" }}>
          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Register a vehicle</h2>
            <ActionForm action={addVehicle} submitLabel="Register vehicle">
              <div className="row-2">
                <div className="field">
                  <label>
                    Registration <span className="req">*</span>
                  </label>
                  <input name="registration" className="input" required placeholder="MH-30-G-7890" />
                </div>
                <div className="field">
                  <label>Type</label>
                  <select name="kind" className="select" defaultValue="JEEP">
                    {["JEEP", "CAR", "BUS", "AMBULANCE", "TRUCK", "MOTORCYCLE"].map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>Make / model</label>
                  <input name="model" className="input" placeholder="Mahindra Bolero" />
                </div>
                <div className="field">
                  <label>Odometer (km)</label>
                  <input name="odometer" type="number" min={0} className="input" defaultValue={0} />
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>Driver</label>
                  <input name="driverName" className="input" placeholder="Const. …" />
                </div>
                <div className="field">
                  <label>Driving licence</label>
                  <input name="driverLicence" className="input" placeholder="MH30…" />
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>Insurance valid till</label>
                  <input name="insuranceExpiry" type="date" className="input" />
                </div>
                <div className="field">
                  <label>Fitness valid till</label>
                  <input name="fitnessExpiry" type="date" className="input" />
                </div>
              </div>
            </ActionForm>
          </section>

          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Fuel entry</h2>
            <ActionForm action={addFuelLog} submitLabel="Record fuel">
              <div className="row-2">
                <div className="field">
                  <label>
                    Vehicle <span className="req">*</span>
                  </label>
                  <select name="vehicleId" className="select" required defaultValue={vehicles[0]?.id ?? ""}>
                    {vehicles.map((vehicle) => (
                      <option key={vehicle.id} value={vehicle.id}>
                        {vehicle.registration} — {vehicle.kind}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Date</label>
                  <input name="filledAt" type="date" className="input" defaultValue={toDateInput(istToday())} />
                </div>
              </div>
              <div className="row-3">
                <div className="field">
                  <label>
                    Litres <span className="req">*</span>
                  </label>
                  <input name="litres" type="number" min={1} step="0.01" className="input" required />
                </div>
                <div className="field">
                  <label>
                    Amount (₹) <span className="req">*</span>
                  </label>
                  <input name="amount" type="number" min={1} className="input" required />
                </div>
                <div className="field">
                  <label>
                    Odometer (km) <span className="req">*</span>
                  </label>
                  <input name="odometer" type="number" min={1} className="input" required />
                </div>
              </div>
            </ActionForm>
          </section>
        </div>
      )}

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.8rem" }}>Fleet</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Registration</th>
                <th>Type</th>
                <th>Model</th>
                <th>Driver</th>
                <th>Odometer</th>
                <th>Insurance</th>
                <th>Fitness</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.length === 0 ? (
                <EmptyRow colSpan={7} message="No vehicles registered." />
              ) : (
                vehicles.map((vehicle) => (
                  <tr key={vehicle.id}>
                    <td className="cell-strong nowrap">{vehicle.registration}</td>
                    <td>
                      <span className="badge badge-navy">{vehicle.kind}</span>
                    </td>
                    <td className="small">{vehicle.model ?? "—"}</td>
                    <td className="small">
                      {vehicle.driverName ?? "—"}
                      {vehicle.driverLicence && <span className="cell-sub">{vehicle.driverLicence}</span>}
                    </td>
                    <td>{vehicle.odometer.toLocaleString("en-IN")} km</td>
                    <td>
                      <span className="tiny muted">{formatDate(vehicle.insuranceExpiry)}</span>
                      <br />
                      {expiryBadge(vehicle.insuranceExpiry)}
                    </td>
                    <td>
                      <span className="tiny muted">{formatDate(vehicle.fitnessExpiry)}</span>
                      <br />
                      {expiryBadge(vehicle.fitnessExpiry)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Recent fuel entries</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Date</th>
                <th>Vehicle</th>
                <th>Litres</th>
                <th>Amount</th>
                <th>Odometer</th>
                <th>Rate / litre</th>
              </tr>
            </thead>
            <tbody>
              {fuelLogs.length === 0 ? (
                <EmptyRow colSpan={6} message="No fuel entries recorded." />
              ) : (
                fuelLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="nowrap">{formatDate(log.filledAt)}</td>
                    <td className="cell-strong">{log.vehicle.registration}</td>
                    <td>{log.litres.toFixed(2)} L</td>
                    <td>{formatINR(log.amountPaise)}</td>
                    <td>{log.odometer.toLocaleString("en-IN")} km</td>
                    <td>{formatINR(Math.round(log.amountPaise / Math.max(log.litres, 0.01)))}</td>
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
