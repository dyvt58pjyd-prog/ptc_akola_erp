import { Layers, UserCog } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { createBatch, createSquad, assignTrainer } from "@/app/actions/people";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function BatchesPage() {
  const user = await requirePermission("batch.read");
  const canManage = can(user, "batch.manage");

  const [batches, courses, trainers] = await Promise.all([
    prisma.batch.findMany({
      orderBy: { code: "asc" },
      include: {
        course: { select: { name: true } },
        squads: { orderBy: { name: "asc" }, include: { _count: { select: { trainees: true } } } },
        trainers: { include: { user: { select: { fullName: true, username: true } } } },
        _count: { select: { trainees: true } },
      },
    }),
    prisma.course.findMany({ where: { active: true }, select: { id: true, name: true, code: true } }),
    prisma.user.findMany({
      where: { isActive: true, roles: { some: { role: { code: "TRAINER" } } } },
      select: { id: true, fullName: true, username: true },
      orderBy: { fullName: "asc" },
    }),
  ]);

  const totalTrainees = batches.reduce((total, batch) => total + batch._count.trainees, 0);

  return (
    <div>
      <PageHeader
        kicker="Module C · Training"
        title="Batches and squads"
        description="A batch is the training unit; squads divide it for drill and supervision. Instructors see only the batches assigned to them."
      />

      <div className="stat-grid">
        <Stat label="Batches" value={batches.length} hint="All statuses" icon={<Layers size={17} />} />
        <Stat label="Trainees on strength" value={totalTrainees} hint="Across all batches" tone="good" />
        <Stat label="Squads" value={batches.reduce((total, batch) => total + batch.squads.length, 0)} hint="Across all batches" />
        <Stat label="Instructors" value={trainers.length} hint="Accounts with the Instructor role" icon={<UserCog size={17} />} />
      </div>

      {canManage && (
        <div className="grid-2" style={{ marginBottom: "1rem" }}>
          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Create batch</h2>
            <ActionForm action={createBatch} submitLabel="Create batch">
              <div className="row-3">
                <div className="field">
                  <label>
                    Batch code <span className="req">*</span>
                  </label>
                  <input name="code" className="input" required placeholder="RC-2027-A" />
                </div>
                <div className="field">
                  <label>Batch number</label>
                  <input name="number" className="input" inputMode="numeric" maxLength={4} placeholder="72" />
                  <p className="tiny muted">Used in the cadet sign-in: batch 72, chest 5 is 72-5.</p>
                </div>
                <div className="field">
                  <label>
                    Name <span className="req">*</span>
                  </label>
                  <input name="name" className="input" required placeholder="Recruit Constable Course, 2027" />
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>
                    Start date <span className="req">*</span>
                  </label>
                  <input name="startDate" type="date" className="input" required />
                </div>
                <div className="field">
                  <label>
                    End date <span className="req">*</span>
                  </label>
                  <input name="endDate" type="date" className="input" required />
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label>Course</label>
                  <select name="courseId" className="select" defaultValue={courses[0]?.id ?? ""}>
                    <option value="">— none —</option>
                    {courses.map((course) => (
                      <option key={course.id} value={course.id}>
                        {course.code} — {course.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Capacity</label>
                  <input name="capacity" type="number" min={1} max={500} defaultValue={120} className="input" />
                </div>
              </div>
            </ActionForm>
          </section>

          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Add squad</h2>
            <ActionForm action={createSquad} submitLabel="Create squad">
              <div className="field">
                <label>
                  Batch <span className="req">*</span>
                </label>
                <select name="batchId" className="select" required defaultValue="">
                  <option value="" disabled>
                    Select a batch
                  </option>
                                    {batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.number ? `Batch ${batch.number} (${batch.code})` : batch.code}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>
                  Squad name <span className="req">*</span>
                </label>
                <input name="name" className="input" required placeholder="A-5" />
              </div>
            </ActionForm>
          </section>
        </div>
      )}

      {canManage && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Assign instructor to batch</h2>
          <p className="muted small" style={{ marginBottom: "0.6rem" }}>
            An instructor's visibility in trainees, attendance and leave is limited to assigned batches.
          </p>
          <ActionForm action={assignTrainer} submitLabel="Assign instructor" resetOnSuccess={false}>
            <div className="row-2">
              <div className="field">
                <label>
                  Batch <span className="req">*</span>
                </label>
                <select name="batchId" className="select" required defaultValue="">
                  <option value="" disabled>
                    Select a batch
                  </option>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.number ? `Batch ${batch.number} (${batch.code})` : batch.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>
                  Instructor <span className="req">*</span>
                </label>
                <select name="userId" className="select" required defaultValue="">
                  <option value="" disabled>
                    Select an instructor
                  </option>
                  {trainers.map((trainer) => (
                    <option key={trainer.id} value={trainer.id}>
                      {trainer.fullName} ({trainer.username})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </ActionForm>
        </section>
      )}

      {batches.map((batch) => (
        <section key={batch.id} className="card">
          <div className="card-head">
            <div>
              <h2>{batch.name}</h2>
              <p className="muted small">
                {batch.number ? `Batch ${batch.number} · ` : ""}
                {batch.code} · {batch.course?.name ?? "No course"} · {formatDate(batch.startDate)} to {formatDate(batch.endDate)}
              </p>
            </div>
            <div className="inline">
              <span className={batch.status === "ACTIVE" ? "badge badge-green" : "badge badge-grey"}>{batch.status}</span>
              <span className="badge badge-navy">
                {batch._count.trainees}/{batch.capacity} trainees
              </span>
            </div>
          </div>

          <div className="grid-2">
            <div>
              <h3 style={{ marginBottom: "0.35rem" }}>Squads</h3>
              {batch.squads.length === 0 ? (
                <p className="muted small">No squads created.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th>Squad</th>
                        <th>Trainees</th>
                      </tr>
                    </thead>
                    <tbody>
                      {batch.squads.map((squad) => (
                        <tr key={squad.id}>
                          <td className="cell-strong">{squad.name}</td>
                          <td>{squad._count.trainees}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div>
              <h3 style={{ marginBottom: "0.35rem" }}>Assigned instructors</h3>
              {batch.trainers.length === 0 ? (
                <p className="muted small">No instructors assigned.</p>
              ) : (
                <ul className="stack" style={{ listStyle: "none" }}>
                  {batch.trainers.map((assignment) => (
                    <li key={assignment.id} className="inline" style={{ justifyContent: "space-between" }}>
                      <span>{assignment.user.fullName}</span>
                      <code className="tiny muted">{assignment.user.username}</code>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
