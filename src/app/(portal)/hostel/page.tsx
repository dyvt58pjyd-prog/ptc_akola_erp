import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import { addBlock, addRoom, allocateBed, vacateBed } from "@/app/actions/facilities";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function HostelPage() {
  const user = await requirePermission("hostel.read");
  const canManage = can(user, "hostel.manage");
  const canAllocate = can(user, "hostel.allocate");

  const [blocks, allocations, trainees] = await Promise.all([
    prisma.hostelBlock.findMany({
      orderBy: { name: "asc" },
      include: {
        rooms: {
          orderBy: { roomNumber: "asc" },
          include: {
            beds: {
              orderBy: { bedNumber: "asc" },
              include: {
                allocations: {
                  where: { vacatedAt: null },
                  include: { trainee: { select: { fullName: true, admissionNo: true, chestNo: true } } },
                },
              },
            },
          },
        },
      },
    }),
    prisma.hostelAllocation.findMany({
      where: { vacatedAt: null },
      orderBy: { allocatedAt: "desc" },
      take: 40,
      include: {
        trainee: { select: { fullName: true, admissionNo: true, chestNo: true } },
        bed: { include: { room: { include: { block: true } } } },
      },
    }),
    prisma.trainee.findMany({
      where: { status: "IN_TRAINING" },
      orderBy: [{ batchId: "asc" }, { chestNo: "asc" }],
      take: 400,
      select: { id: true, fullName: true, admissionNo: true, chestNo: true, batch: { select: { code: true } } },
    }),
  ]);

  const allBeds = blocks.flatMap((block) => block.rooms.flatMap((room) => room.beds));
  const freeBeds = allBeds.filter((bed) => bed.allocations.length === 0);
  const occupancy = allBeds.length > 0 ? Math.round(((allBeds.length - freeBeds.length) / allBeds.length) * 100) : 0;

  return (
    <div>
      <PageHeader
        kicker="Module H · Accommodation"
        title="Hostel management"
        description="Blocks, rooms and beds with a single active occupant per bed. Vacating closes the allocation but keeps it in history."
      />

      <div className="stat-grid">
        <Stat label="Blocks" value={blocks.length} hint="Accommodation blocks" />
        <Stat label="Beds" value={allBeds.length} hint="Total capacity" />
        <Stat label="Occupied" value={allBeds.length - freeBeds.length} hint={`${occupancy}% occupancy`} tone="good" />
        <Stat label="Free" value={freeBeds.length} hint="Available now" tone={freeBeds.length === 0 ? "warn" : "navy"} />
      </div>

      {canManage && (
        <div className="grid-2" style={{ marginBottom: "1rem" }}>
          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Add block</h2>
            <ActionForm action={addBlock} submitLabel="Create block">
              <div className="field">
                <label>
                  Block name <span className="req">*</span>
                </label>
                <input name="name" className="input" required placeholder="Block C — Ajanta" />
              </div>
              <div className="row-2">
                <div className="field">
                  <label>Floors</label>
                  <input name="floors" type="number" min={1} max={10} defaultValue={2} className="input" />
                </div>
                <div className="field">
                  <label>Warden</label>
                  <input name="wardenName" className="input" placeholder="Warden in charge" />
                </div>
              </div>
            </ActionForm>
          </section>

          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Add room</h2>
            <ActionForm action={addRoom} submitLabel="Create room">
              <div className="field">
                <label>
                  Block <span className="req">*</span>
                </label>
                <select name="blockId" className="select" required defaultValue="">
                  <option value="" disabled>
                    Select a block
                  </option>
                  {blocks.map((block) => (
                    <option key={block.id} value={block.id}>
                      {block.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>
                    Room number <span className="req">*</span>
                  </label>
                  <input name="roomNumber" className="input" required placeholder="C-01" />
                </div>
                <div className="field">
                  <label>Capacity</label>
                  <input name="capacity" type="number" min={1} max={12} defaultValue={4} className="input" />
                </div>
              </div>
            </ActionForm>
          </section>
        </div>
      )}

      {canAllocate && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Allocate a bed</h2>
          <ActionForm action={allocateBed} submitLabel="Allocate" resetOnSuccess={false}>
            <div className="row-2">
              <div className="field">
                <label>
                  Trainee <span className="req">*</span>
                </label>
                <select name="traineeId" className="select" required defaultValue="">
                  <option value="" disabled>
                    Select a trainee
                  </option>
                  {trainees.map((trainee) => (
                    <option key={trainee.id} value={trainee.id}>
                      Chest {trainee.chestNo} · {trainee.batch?.code ?? "—"} — {trainee.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>
                  Free bed <span className="req">*</span>
                </label>
                <select name="bedId" className="select" required defaultValue="">
                  <option value="" disabled>
                    {freeBeds.length === 0 ? "No free beds" : "Select a bed"}
                  </option>
                  {blocks.map((block) => {
                    const free = block.rooms.flatMap((room) =>
                      room.beds
                        .filter((bed) => bed.allocations.length === 0)
                        .map((bed) => ({ bed, room }))
                    );
                    if (free.length === 0) return null;
                    return (
                      <optgroup key={block.id} label={block.name}>
                        {free.map(({ bed, room }) => (
                          <option key={bed.id} value={bed.id}>
                            {room.roomNumber} · bed {bed.bedNumber}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
              </div>
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.8rem" }}>Occupancy map</h2>
        {blocks.length === 0 && <p className="empty">No hostel blocks recorded.</p>}
        {blocks.map((block) => (
          <div key={block.id} className="block">
            <div className="block-head">
              <strong>{block.name}</strong>
              <span>
                {block.wardenName ? `Warden: ${block.wardenName} · ` : ""}
                {block.floors} floors · {block.rooms.length} rooms
              </span>
            </div>
            <div className="room-grid">
              {block.rooms.map((room) => {
                const taken = room.beds.filter((bed) => bed.allocations.length > 0).length;
                return (
                  <div key={room.id} className="room">
                    <div className="room-head">
                      <strong>{room.roomNumber}</strong>
                      <span className={taken === room.capacity ? "badge badge-red" : "badge badge-grey"}>
                        {taken}/{room.capacity}
                      </span>
                    </div>
                    <ul>
                      {room.beds.map((bed) => {
                        const occupant = bed.allocations[0]?.trainee;
                        return (
                          <li key={bed.id} className={occupant ? "taken" : ""}>
                            <span>Bed {bed.bedNumber}</span>
                            <span>{occupant ? `#${occupant.chestNo} ${occupant.fullName.split(" ").slice(0, 2).join(" ")}` : "Free"}</span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
              {block.rooms.length === 0 && <p className="muted small">No rooms yet.</p>}
            </div>
          </div>
        ))}
      </section>

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Active allocations ({allocations.length})</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Chest no.</th>
                <th>Trainee</th>
                <th>Admission no.</th>
                <th>Block</th>
                <th>Room</th>
                <th>Bed</th>
                <th>Allocated</th>
                {canAllocate && <th className="right">Action</th>}
              </tr>
            </thead>
            <tbody>
              {allocations.length === 0 ? (
                <EmptyRow colSpan={8} message="No trainees are currently allocated." />
              ) : (
                allocations.map((allocation) => (
                  <tr key={allocation.id}>
                    <td className="nowrap">
                      <span className="badge badge-navy">{allocation.trainee.chestNo}</span>
                    </td>
                    <td className="cell-strong">{allocation.trainee.fullName}</td>
                    <td className="nowrap">
                      <code>{allocation.trainee.admissionNo}</code>
                    </td>
                    <td>{allocation.bed.room.block.name}</td>
                    <td>{allocation.bed.room.roomNumber}</td>
                    <td>{allocation.bed.bedNumber}</td>
                    <td className="nowrap">{formatDate(allocation.allocatedAt)}</td>
                    {canAllocate && (
                      <td className="right">
                        <RecordAction
                          action={vacateBed}
                          fields={{ id: allocation.id }}
                          label="Vacate"
                          confirmText={`Vacate the bed held by ${allocation.trainee.fullName}?`}
                        />
                      </td>
                    )}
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
