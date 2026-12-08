import Link from "next/link";
import { Search } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { can, requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * One search box across the registers, section by section. Each section appears
 * only when the signed-in account may read that register, and every result links
 * to the record itself, so the search never widens what the caller can see.
 */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams;
  const user = await requireUser();
  const q = (params.q ?? "").trim();
  const like = { contains: q, mode: "insensitive" as const };

  const [trainees, staff, batches, notices, passes, applications] = q
    ? await Promise.all([
        can(user, "trainee.read")
          ? prisma.trainee.findMany({
              where: {
                OR: [{ fullName: like }, { admissionNo: like }, { chestNo: { contains: q } }, { mobile: { contains: q } }],
              },
              include: { batch: { select: { code: true } } },
              take: 12,
            })
          : [],
        can(user, "staff.read")
          ? prisma.staff.findMany({
              where: { OR: [{ fullName: like }, { employeeCode: like }, { mobile: { contains: q } }] },
              take: 12,
            })
          : [],
        can(user, "batch.read")
          ? prisma.batch.findMany({ where: { OR: [{ code: like }, { name: like }, { number: { contains: q } }] }, take: 10 })
          : [],
        can(user, "notice.read")
          ? prisma.announcement.findMany({ where: { OR: [{ title: like }, { body: like }] }, take: 10, orderBy: { createdAt: "desc" } })
          : [],
        can(user, "outpass.read")
          ? prisma.gatePass.findMany({
              where: { passNo: like },
              include: { trainee: { select: { fullName: true, chestNo: true } } },
              take: 10,
            })
          : [],
        can(user, "trainee.create")
          ? prisma.enrollment.findMany({
              where: { OR: [{ reference: like }, { fullName: like }, { mobile: { contains: q } }] },
              take: 10,
              orderBy: { createdAt: "desc" },
            })
          : [],
      ])
    : [[], [], [], [], [], []];

  const totalResults =
    trainees.length + staff.length + batches.length + notices.length + passes.length + applications.length;

  return (
    <div>
      <PageHeader
        kicker="Module A · Lookup"
        title="Search"
        description="Search cadets, staff, batches, gate passes, applications and announcements from one place. Only registers your account may read are searched."
      />

      <form method="get" action="/search" className="filter-bar">
        <div className="search" style={{ flex: 1 }}>
          <Search size={14} />
          <input
            className="input"
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Chest number, name, admission number, pass number, reference…"
            aria-label="Search"
            autoFocus
          />
        </div>
        <button type="submit" className="btn btn-primary btn-sm">
          Search
        </button>
      </form>

      {!q && <p className="muted small">Type at least part of a name, number or reference to begin.</p>}
      {q && <p className="muted small">{totalResults} result{totalResults === 1 ? "" : "s"} for “{q}”.</p>}

      {trainees.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: "0.6rem" }}>Cadets</h2>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Chest no.</th>
                  <th>Name</th>
                  <th>Admission no.</th>
                  <th>Batch</th>
                  <th className="right">Open</th>
                </tr>
              </thead>
              <tbody>
                {trainees.map((trainee) => (
                  <tr key={trainee.id}>
                    <td>
                      <span className="badge badge-navy">{trainee.chestNo}</span>
                    </td>
                    <td className="cell-strong">{trainee.fullName}</td>
                    <td>
                      <code>{trainee.admissionNo}</code>
                    </td>
                    <td>{trainee.batch?.code ?? "—"}</td>
                    <td className="right">
                      <Link href={`/trainees/${trainee.id}`} className="btn btn-outline btn-sm">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {applications.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: "0.6rem" }}>Enrolment applications</h2>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Name</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((application) => (
                  <tr key={application.id}>
                    <td>
                      <code>{application.reference}</code>
                    </td>
                    <td>{application.fullName}</td>
                    <td>
                      <span className="badge badge-grey">{application.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="tiny muted" style={{ marginTop: "0.5rem" }}>
            <Link href="/enrollments">Open the full review queue</Link>
          </p>
        </section>
      )}

      {staff.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: "0.6rem" }}>Staff</h2>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Designation</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((person) => (
                  <tr key={person.id}>
                    <td>
                      <code>{person.employeeCode}</code>
                    </td>
                    <td>{person.fullName}</td>
                    <td>{person.designation}</td>
                    <td>
                      <span className="badge badge-grey">{person.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {passes.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: "0.6rem" }}>Gate passes</h2>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Pass no.</th>
                  <th>Cadet</th>
                  <th>Status</th>
                  <th className="right">Sheet</th>
                </tr>
              </thead>
              <tbody>
                {passes.map((pass) => (
                  <tr key={pass.id}>
                    <td>
                      <code>{pass.passNo}</code>
                    </td>
                    <td>
                      {pass.trainee.chestNo} {pass.trainee.fullName}
                    </td>
                    <td>
                      <span className="badge badge-grey">{pass.status}</span>
                    </td>
                    <td className="right">
                      <Link href={`/gate-pass/${pass.id}`} className="btn btn-outline btn-sm">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {batches.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: "0.6rem" }}>Batches</h2>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Period</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr key={batch.id}>
                    <td>{batch.code}</td>
                    <td>{batch.name}</td>
                    <td className="nowrap tiny">
                      {formatDate(batch.startDate)} – {formatDate(batch.endDate)}
                    </td>
                    <td>
                      <span className="badge badge-grey">{batch.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {notices.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: "0.6rem" }}>Announcements</h2>
          <ul className="license-steps" style={{ marginTop: 0, paddingLeft: "1.1rem" }}>
            {notices.map((notice) => (
              <li key={notice.id}>
                <Link href="/notices">{notice.title}</Link>
                {notice.publishedAt ? <span className="cell-sub">Published {formatDate(notice.publishedAt)}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
