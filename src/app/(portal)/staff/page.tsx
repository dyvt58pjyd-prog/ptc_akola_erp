import Link from "next/link";
import Image from "next/image";
import { UserPlus } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { EmptyRow, FilterBar, PageHeader, Pagination, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import { createStaff, setStaffStatus } from "@/app/actions/people";
import {
  DESIGNATION_OPTIONS,
  groupStaffByDesignation,
  tierForDesignation,
  tierOrder,
} from "@/lib/staff-hierarchy";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;
const STATUSES = ["ACTIVE", "ON_LEAVE", "TRANSFERRED", "RETIRED"];

const OFFICER_TIERS = new Set([
  "principal",
  "deputy-principal-admin",
  "deputy-principal-training",
  "police-inspector",
  "reserve-police-inspector",
  "assistant-police-inspector",
  "police-sub-inspector",
  "reserve-police-sub-inspector",
  "law-director",
  "administrative-officer",
  "medical-officer",
]);

function initials(fullName: string) {
  return fullName
    .replace(/\b(shri|smt|dr|mr|mrs|ms)\.?\s/gi, "")
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function statusBadge(status: string) {
  return status === "ACTIVE" ? "badge badge-green" : status === "ON_LEAVE" ? "badge badge-gold" : "badge badge-grey";
}

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; dept?: string; page?: string }>;
}) {
  const params = await searchParams;
  const user = await requirePermission("staff.read");

  const q = (params.q ?? "").trim();
  const status = STATUSES.includes(params.status ?? "") ? (params.status as string) : undefined;
  const dept = params.dept || undefined;
  const page = Math.max(1, Number(params.page) || 1);

  const where = {
    ...(status ? { status } : {}),
    ...(dept ? { departmentId: dept } : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q } },
            { employeeCode: { contains: q } },
            { designation: { contains: q } },
            { mobile: { contains: q } },
          ],
        }
      : {}),
  };

  const [total, staff, directory, departments] = await Promise.all([
    prisma.staff.count({ where }),
    prisma.staff.findMany({
      where,
      include: { department: { select: { name: true } } },
      orderBy: { employeeCode: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.staff.findMany({
      where,
      include: { department: { select: { name: true } } },
      take: 400,
    }),
    prisma.department.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  const groups = groupStaffByDesignation(directory);
  const officers = directory.filter((person) => OFFICER_TIERS.has(tierForDesignation(person.designation).key));
  const instructors = directory.filter((person) => tierForDesignation(person.designation).key.includes("instructor"));
  const onLeave = directory.filter((person) => person.status === "ON_LEAVE").length;
  const topTier = groups.length > 0 ? [...groups].sort((a, b) => tierOrder(a.tier) - tierOrder(b.tier))[0] : null;

  return (
    <div>
      <PageHeader
        kicker="Module E · Establishment"
        title="Staff & establishment"
        description="The centre's team sheet, senior-most designation first — Principal, Deputy Principals, Inspectors, Sub-Inspectors, staff officers, instructors and ministerial staff. Staff without a login still appear here."
        actions={
          can(user, "staff.create") ? (
            <Link href="/staff/registrations" className="btn btn-outline btn-sm">
              <UserPlus size={13} /> Staff registration
            </Link>
          ) : undefined
        }
      />

      <div className="stat-grid">
        <Stat label="Sanctioned strength on roll" value={directory.length} hint="matching the current filter" />
        <Stat label="Officers" value={officers.length} hint="Principal to Sub-Inspector and staff officers" />
        <Stat label="Instructors" value={instructors.length} hint="drill, PT, weapon, law and subject instructors" />
        <Stat label="On leave" value={onLeave} hint="temporarily away" tone={onLeave > 0 ? "warn" : "navy"} />
        <Stat
          label="Senior-most post"
          value={topTier ? topTier.tier.title.split(" (")[0] : "—"}
          hint={topTier ? `${topTier.members.length} on strength` : "no records"}
        />
      </div>

      <section className="card">
        <div className="card-head">
          <div>
            <h2>Team by designation</h2>
            <p className="muted small" style={{ marginBottom: 0 }}>
              Ordered as the centre publishes its establishment — every post from Principal downwards, with the
              officers holding it.
            </p>
          </div>
          <span className="badge badge-navy">{directory.length} personnel</span>
        </div>

        {groups.length === 0 ? (
          <p className="muted small">No staff records match this filter.</p>
        ) : (
          groups.map((group, index) => (
            <div className="staff-tier" key={group.tier.key}>
              <div className="tier-head">
                <span className="tier-num">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{group.tier.title}</h3>
                  <span className="cell-sub">{group.tier.marathi}</span>
                </div>
                <span className="badge badge-grey" style={{ marginLeft: "auto" }}>
                  {group.members.length}
                </span>
              </div>
              <div className="staff-grid">
                {group.members.map((person) => (
                  <article className="staff-card" key={person.id}>
                    <div className="staff-card-top">
                      {person.photoUrl ? (
                        <Image
                          src={person.photoUrl}
                          alt={`Photograph of ${person.fullName}`}
                          width={34}
                          height={34}
                          className="staff-photo"
                          unoptimized
                        />
                      ) : (
                        <span className="staff-initials">{initials(person.fullName)}</span>
                      )}
                      <div>
                        <strong>{person.fullName}</strong>
                        <span className="cell-sub">{person.rank ?? person.designation}</span>
                      </div>
                    </div>
                    <dl className="staff-meta">
                      <div>
                        <dt>Code</dt>
                        <dd>
                          <code>{person.employeeCode}</code>
                        </dd>
                      </div>
                      <div>
                        <dt>Section</dt>
                        <dd>{person.department?.name ?? "—"}</dd>
                      </div>
                      <div>
                        <dt>Mobile</dt>
                        <dd>{person.mobile ?? "—"}</dd>
                      </div>
                    </dl>
                    <span className={statusBadge(person.status)} style={{ alignSelf: "flex-start" }}>
                      {person.status.replace("_", " ")}
                    </span>
                  </article>
                ))}
              </div>
            </div>
          ))
        )}
      </section>

      {can(user, "staff.create") && (
        <section className="card">
          <h2 style={{ marginBottom: "0.7rem" }}>Register staff member</h2>
          <ActionForm action={createStaff} submitLabel="Save staff record">
            <div className="row-3">
              <div className="field">
                <label>
                  Employee code <span className="req">*</span>
                </label>
                <input name="employeeCode" className="input" required placeholder="PTC-AKL-031" />
              </div>
              <div className="field">
                <label>
                  Full name <span className="req">*</span>
                </label>
                <input name="fullName" className="input" required placeholder="Shri. A. B. Patil" />
              </div>
              <div className="field">
                <label>
                  Designation <span className="req">*</span>
                </label>
                <input
                  name="designation"
                  className="input"
                  required
                  list="staff-designations"
                  placeholder="Police Sub-Inspector"
                />
                <datalist id="staff-designations">
                  {DESIGNATION_OPTIONS.map((designation) => (
                    <option key={designation} value={designation} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="row-3">
              <div className="field">
                <label>Rank</label>
                <input name="rank" className="input" placeholder="HC / PSI / Dy.S.P." />
              </div>
              <div className="field">
                <label>Department</label>
                <select name="departmentId" className="select" defaultValue="">
                  <option value="">— unassigned —</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Joining date</label>
                <input name="joiningDate" type="date" className="input" />
              </div>
            </div>
            <div className="row-2">
              <div className="field">
                <label>Mobile</label>
                <input name="mobile" className="input" inputMode="numeric" placeholder="10-digit number" />
              </div>
              <div className="field">
                <label>Email</label>
                <input name="email" type="email" className="input" placeholder="name@ptcakola.gov.in" />
              </div>
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <div>
            <h2>Staff register</h2>
            <p className="muted small" style={{ marginBottom: 0 }}>
              Every record with posting and service status for day-to-day establishment work.
            </p>
          </div>
        </div>

        <FilterBar
          action="/staff"
          exportRegister="staff"
          placeholder="Search name, code, designation…"
          value={q}
          selects={[
            {
              name: "status",
              label: "All statuses",
              value: status,
              options: STATUSES.map((value) => ({ value, label: value.replace("_", " ") })),
            },
            {
              name: "dept",
              label: "All departments",
              value: dept,
              options: departments.map((department) => ({ value: department.id, label: department.name })),
            },
          ]}
        />

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Designation</th>
                <th>Department</th>
                <th>Mobile</th>
                <th>Status</th>
                {can(user, "staff.update") && <th className="right">Action</th>}
              </tr>
            </thead>
            <tbody>
              {staff.length === 0 ? (
                <EmptyRow colSpan={7} message="No staff records match this filter." />
              ) : (
                staff.map((person) => (
                  <tr key={person.id}>
                    <td className="nowrap">
                      <code>{person.employeeCode}</code>
                    </td>
                    <td>
                      <span className="cell-strong">{person.fullName}</span>
                      {person.rank && <span className="cell-sub">{person.rank}</span>}
                    </td>
                    <td>{person.designation}</td>
                    <td>{person.department?.name ?? "—"}</td>
                    <td>{person.mobile ?? "—"}</td>
                    <td>
                      <span className={statusBadge(person.status)}>{person.status.replace("_", " ")}</span>
                    </td>
                    {can(user, "staff.update") && (
                      <td className="right">
                        <div className="inline" style={{ justifyContent: "flex-end" }}>
                          {person.status !== "ACTIVE" ? (
                            <RecordAction action={setStaffStatus} fields={{ id: person.id, status: "ACTIVE" }} label="Mark active" variant="primary" />
                          ) : (
                            <>
                              <RecordAction action={setStaffStatus} fields={{ id: person.id, status: "ON_LEAVE" }} label="On leave" />
                              <RecordAction
                                action={setStaffStatus}
                                fields={{ id: person.id, status: "TRANSFERRED" }}
                                label="Transfer out"
                                confirmText={`Mark ${person.fullName} as transferred? The record stays in the register.`}
                              />
                            </>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <Pagination basePath="/staff" page={page} pageSize={PAGE_SIZE} total={total} params={{ q, status, dept }} />
      </section>
    </div>
  );
}
