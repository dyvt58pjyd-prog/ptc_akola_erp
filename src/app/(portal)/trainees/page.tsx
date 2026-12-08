import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can, visibleBatchIds } from "@/lib/auth";
import { EmptyRow, FilterBar, PageHeader, Pagination } from "@/components/ui";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 15;
const STATUSES = ["IN_TRAINING", "COMPLETED", "RETURNED", "ARCHIVED"];

export default async function TraineesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; batch?: string; status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const user = await requirePermission("trainee.read");
  const scope = await visibleBatchIds(user);

  const q = (params.q ?? "").trim();
  const batchId = params.batch || undefined;
  const status = STATUSES.includes(params.status ?? "") ? (params.status as string) : undefined;
  const page = Math.max(1, Number(params.page) || 1);

  const batches = await prisma.batch.findMany({
    where: scope ? { id: { in: scope } } : {},
    orderBy: { code: "asc" },
    select: { id: true, code: true, name: true },
  });
  const allowedBatchIds = scope ?? batches.map((batch) => batch.id);

  const where = {
    ...(batchId ? { batchId } : { batchId: { in: allowedBatchIds } }),
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q } },
            { admissionNo: { contains: q } },
            { chestNo: { contains: q } },
            { district: { contains: q } },
          ],
        }
      : {}),
  };

  // Chest numbers are the working identity on parade, so the register runs
  // numerically within each batch rather than as text (1, 2, … 10, not 1, 10, 2).
  const matches = await prisma.trainee.findMany({
    where,
    include: { batch: { select: { code: true } }, squad: { select: { name: true } } },
  });
  matches.sort(
    (a, b) =>
      (a.batch?.code ?? "").localeCompare(b.batch?.code ?? "") ||
      Number(a.chestNo) - Number(b.chestNo)
  );

  const total = matches.length;
  const trainees = matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const canReview = can(user, "trainee.create");

  return (
    <div>
      <PageHeader
        kicker="Module B · Personnel"
        title="Trainee register"
        description="Trainees are known by their chest number on parade and in the lines, so it leads every record. Chest numbers are unique within a batch; admission numbers are unique and immutable."
      />

      {canReview && (
        <div className="alert alert-info" style={{ marginBottom: "1rem" }}>
          <ClipboardList size={15} /> Cadets join only through the public enrolment form. Review submitted
          applications and admit them with a batch there.{" "}
          <Link href="/enrollments" style={{ fontWeight: 700, textDecoration: "underline" }}>
            Open enrolment applications
          </Link>
        </div>
      )}

      <section className="card">
        <FilterBar
          action="/trainees"
          exportRegister="trainees"
          placeholder="Search chest no., name, admission or district…"
          value={q}
          selects={[
            {
              name: "batch",
              label: "All batches",
              value: batchId,
              options: batches.map((batch) => ({ value: batch.id, label: batch.code })),
            },
            {
              name: "status",
              label: "All statuses",
              value: status,
              options: STATUSES.map((value) => ({ value, label: value.replace("_", " ") })),
            },
          ]}
        />

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Chest no.</th>
                <th>Name</th>
                <th>Admission no.</th>
                <th>Batch / squad</th>
                <th>District</th>
                <th>Status</th>
                <th className="right">Record</th>
              </tr>
            </thead>
            <tbody>
              {trainees.length === 0 ? (
                <EmptyRow colSpan={7} message="No trainees match this filter." />
              ) : (
                trainees.map((trainee) => (
                  <tr key={trainee.id}>
                    <td className="nowrap">
                      <span className="badge badge-navy">{trainee.chestNo}</span>
                    </td>
                    <td>
                      <span className="cell-strong">{trainee.fullName}</span>
                      {trainee.mobile && <span className="cell-sub">{trainee.mobile}</span>}
                    </td>
                    <td className="nowrap">
                      <code>{trainee.admissionNo}</code>
                    </td>
                    <td>
                      {trainee.batch?.code ?? "—"}
                      <span className="cell-sub">{trainee.squad ? `Squad ${trainee.squad.name}` : "No squad"}</span>
                    </td>
                    <td>{trainee.district ?? "—"}</td>
                    <td>
                      <span
                        className={
                          trainee.status === "IN_TRAINING"
                            ? "badge badge-green"
                            : trainee.status === "COMPLETED"
                              ? "badge badge-navy"
                              : "badge badge-grey"
                        }
                      >
                        {trainee.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="right">
                      <Link href={`/trainees/${trainee.id}`} className="btn btn-outline btn-sm">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination
          basePath="/trainees"
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          params={{ q, batch: batchId, status }}
        />
      </section>
    </div>
  );
}
