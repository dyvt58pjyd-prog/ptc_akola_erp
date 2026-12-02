import Image from "next/image";
import { headers } from "next/headers";
import { BadgeCheck, Link2, ShieldAlert } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, isAdministrativeOfficer } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import CopyButton from "@/components/CopyButton";
import {
  approveStaffRegistration,
  createStaffInvite,
  rejectStaffRegistration,
} from "@/app/actions/staff-registration";
import { DESIGNATION_OPTIONS } from "@/lib/staff-hierarchy";
import { STAFF_ROLE_OPTIONS, roleForDesignation } from "@/lib/staff-roles";
import { formatDate, formatDateTime } from "@/lib/format";
import { getLocale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function StaffRegistrationsPage() {
  const user = await requirePermission("staff.create");
  const locale = await getLocale();
  const officer = isAdministrativeOfficer(user);

  const [invites, pending, decided, departments] = await Promise.all([
    prisma.staffInvite.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.staffRegistration.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" } }),
    prisma.staffRegistration.findMany({ where: { status: { not: "PENDING" } }, orderBy: { decidedAt: "desc" }, take: 12 }),
    prisma.department.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const headerList = await headers();
  const host = headerList.get("host") ?? "127.0.0.1:3001";
  const proto = headerList.get("x-forwarded-proto") ?? (host.startsWith("127.") || host.startsWith("localhost") ? "http" : "https");
  const baseUrl = `${proto}://${host}`;

  const now = Date.now();
  const inviteState = (invite: { usedAt: Date | null; expiresAt: Date }) =>
    invite.usedAt ? "Used" : invite.expiresAt.getTime() < now ? "Expired" : "Active";
  const inviteBadge = (state: string) =>
    state === "Active" ? "badge badge-green" : state === "Used" ? "badge badge-navy" : "badge badge-grey";

  return (
    <div>
      <PageHeader
        kicker="Module E · Establishment"
        title="Staff registration"
        description="Issue a one-time registration link, then approve the staff member's account. The applicant chooses their own password; the username is their mobile number, and the account stays disabled until approved."
      />

      <div className="stat-grid">
        <Stat label="Links active" value={invites.filter((invite) => inviteState(invite) === "Active").length} hint="Unused registration links" tone="good" />
        <Stat label="Awaiting approval" value={pending.length} hint="Submitted registrations" tone={pending.length > 0 ? "warn" : "navy"} />
        <Stat label="Approved" value={decided.filter((registration) => registration.status === "APPROVED").length} hint="Recent accounts enabled" />
        <Stat label="Rejected" value={decided.filter((registration) => registration.status === "REJECTED").length} hint="Recent refusals" tone="bad" />
      </div>

      {!officer && (
        <div className="alert alert-error">
          <ShieldAlert size={16} /> Only the Administrative Officer can issue links, approve registrations or reject them. You can
          read this page.
        </div>
      )}

      {officer && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <div className="card-head">
            <div>
              <h2>Issue a registration link</h2>
              <p className="muted small">
                Each link works once. Pin the designation and department when the post is already decided, or leave them open for
                the applicant.
              </p>
            </div>
            <span className="badge badge-gold">Administrative Officer</span>
          </div>

          <ActionForm action={createStaffInvite} submitLabel="Create link">
            <div className="row-3">
              <div className="field">
                <label>Designation (optional)</label>
                <select name="designation" className="select" defaultValue="">
                  <option value="">Open — applicant chooses</option>
                  {DESIGNATION_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Department (optional)</label>
                <select name="departmentId" className="select" defaultValue="">
                  <option value="">Not assigned</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Valid for (days)</label>
                <input name="days" type="number" className="input" min={1} max={60} defaultValue={7} />
              </div>
            </div>
            <div className="field">
              <label>Note (optional)</label>
              <input name="note" className="input" maxLength={160} placeholder="e.g. New drill instructor, batch 71" />
            </div>
          </ActionForm>
        </section>
      )}

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.75rem" }}>Registration links</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Created</th>
                <th>For</th>
                <th>Expires</th>
                <th>Status</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              {invites.length === 0 ? (
                <EmptyRow colSpan={5} message="No registration link has been issued yet." />
              ) : (
                invites.map((invite) => {
                  const state = inviteState(invite);
                  const link = `${baseUrl}/staff/register?token=${invite.token}`;
                  return (
                    <tr key={invite.id}>
                      <td className="small">
                        <span>{invite.createdByName}</span>
                        <span className="cell-sub">{formatDateTime(invite.createdAt)}</span>
                      </td>
                      <td className="small">
                        <span>{invite.designation ?? "Open designation"}</span>
                        <span className="cell-sub">
                          {invite.departmentId
                            ? departments.find((department) => department.id === invite.departmentId)?.name ?? "Department"
                            : invite.note ?? "No department"}
                        </span>
                      </td>
                      <td className="small nowrap">{formatDate(invite.expiresAt)}</td>
                      <td>
                        <span className={inviteBadge(state)}>{state}</span>
                        {invite.usedAt && <span className="cell-sub">used {formatDate(invite.usedAt)}</span>}
                      </td>
                      <td>
                        {state === "Active" ? (
                          <div className="link-cell">
                            <code className="link-box">/staff/register?token={invite.token}</code>
                            <CopyButton value={link} />
                          </div>
                        ) : (
                          <span className="tiny muted">Consumed</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.2rem" }}>Applications awaiting approval</h2>
        <p className="muted small" style={{ marginBottom: "0.8rem" }}>
          Check the photograph and particulars, confirm the role that fits the designation, then approve. The sign-in
          (mobile number) is enabled at that moment.
        </p>

        {pending.length === 0 ? (
          <p className="muted small">No staff registration is waiting for approval.</p>
        ) : (
          <div className="reg-grid">
            {pending.map((registration) => (
              <article key={registration.id} className="reg-card">
                <div className="profile-top">
                  {registration.photoUrl ? (
                    <Image
                      src={registration.photoUrl}
                      alt={`Photograph of ${registration.fullName}`}
                      width={84}
                      height={104}
                      className="enroll-photo-thumb"
                      unoptimized
                    />
                  ) : (
                    <div className="enroll-photo-thumb placeholder" style={{ width: 84, height: 104 }}>
                      No photo
                    </div>
                  )}
                  <div>
                    <strong>{registration.fullName}</strong>
                    <span className="cell-sub">{registration.designation}</span>
                    <span className="cell-sub">
                      <code>{registration.mobile}</code> · username
                    </span>
                    <span className="cell-sub">
                      {registration.email ?? "No email"} · {formatDate(registration.joiningDate)}
                    </span>
                    <span className="cell-sub">
                      Ref <code>{registration.reference}</code> · {formatDateTime(registration.createdAt)}
                    </span>
                  </div>
                </div>

                {officer ? (
                  <>
                    <ActionForm action={approveStaffRegistration} submitLabel="Approve and enable account">
                      <input type="hidden" name="id" value={registration.id} />
                      <div className="row-2">
                        <div className="field">
                          <label>Role</label>
                          <select name="roleCode" className="select" defaultValue={roleForDesignation(registration.designation)}>
                            {STAFF_ROLE_OPTIONS.map((role) => (
                              <option key={role.code} value={role.code}>
                                {role.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="field">
                          <label>Employee code</label>
                          <input name="employeeCode" className="input" placeholder="Auto — next free PTC-AKL code" />
                        </div>
                      </div>
                      <div className="field">
                        <label>Approval note (optional)</label>
                        <input name="note" className="input" maxLength={200} />
                      </div>
                    </ActionForm>
                    <RecordAction
                      action={rejectStaffRegistration}
                      fields={{ id: registration.id }}
                      label="Reject application"
                      withNote
                      noteRequired
                      noteLabel="Reason for rejection"
                    />
                  </>
                ) : (
                  <p className="tiny muted">Awaiting the Administrative Officer.</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginBottom: "0.75rem" }}>Recently decided</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Staff member</th>
                <th>Designation</th>
                <th>Sign-in</th>
                <th>Decision</th>
                <th>Employee code</th>
                <th>Decided</th>
              </tr>
            </thead>
            <tbody>
              {decided.length === 0 ? (
                <EmptyRow colSpan={6} message="No staff registration has been decided yet." />
              ) : (
                decided.map((registration) => (
                  <tr key={registration.id}>
                    <td>
                      <span className="cell-strong">{registration.fullName}</span>
                      <span className="cell-sub">{registration.reference}</span>
                    </td>
                    <td className="small">{registration.designation}</td>
                    <td>
                      <code>{registration.mobile}</code>
                    </td>
                    <td>
                      <span className={registration.status === "APPROVED" ? "badge badge-green" : "badge badge-red"}>
                        {registration.status}
                      </span>
                      {registration.decisionNote && <span className="cell-sub">{registration.decisionNote}</span>}
                    </td>
                    <td className="small">{registration.employeeCode ?? "—"}</td>
                    <td className="small">
                      {registration.decidedByName}
                      <span className="cell-sub">{formatDateTime(registration.decidedAt)}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <p className="tiny muted" style={{ marginTop: "0.7rem" }}>
          <BadgeCheck size={12} /> Approved accounts sign in with their mobile number and the password they chose. Rejected
          accounts remain disabled; the record stays here.
        </p>
        <p className="tiny muted" style={{ marginTop: "0.25rem" }}>
          <Link2 size={12} /> Local links are shown from {baseUrl}. Send the full link through official channels only.
        </p>
      </section>
    </div>
  );
}
