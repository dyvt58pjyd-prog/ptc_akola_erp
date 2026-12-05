import Link from "next/link";
import { KeyRound, ShieldCheck, UserPlus, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can, PERMISSIONS, SCOPES } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import { formatDateTime } from "@/lib/format";
import {
  createUser,
  setUserActive,
  unlockUser,
  resetPassword,
  grantRole,
  revokeRole,
  togglePermission,
} from "@/app/actions/access";

export const dynamic = "force-dynamic";

const TABS = [
  { id: "accounts", label: "Accounts", icon: Users },
  { id: "roles", label: "Roles & capabilities", icon: ShieldCheck },
];

export default async function AccessPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; role?: string; view?: string }>;
}) {
  const params = await searchParams;
  const tab = params.tab === "roles" ? "roles" : "accounts";
  const cadetView = tab === "accounts" && params.view === "cadets";
  const user = await requirePermission("access.user.read");

  // Staff logins and cadet logins are two separate account registers. The vendor
  // seat belongs to neither, and the cadet register only holds TRAINEE accounts.
  const staffWhere = { roles: { none: { role: { code: { in: ["DEVELOPER", "TRAINEE"] } } } } };
  const cadetWhere = { roles: { some: { role: { code: "TRAINEE" } } } };

  const [accounts, roles, departments, staffAccounts, cadetAccounts] = await Promise.all([
    prisma.user.findMany({
      where: cadetView ? cadetWhere : staffWhere,
      orderBy: { createdAt: "asc" },
      take: 300,
      include: {
        roles: { include: { role: true, department: { select: { name: true } } } },
        traineeRecord: { select: { admissionNo: true, chestNo: true, batch: { select: { code: true } } } },
      },
    }),
    prisma.role.findMany({
      where: { code: { not: "DEVELOPER" } },
      orderBy: { code: "asc" },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    }),
    prisma.department.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.user.count({ where: staffWhere }),
    prisma.user.count({ where: cadetWhere }),
  ]);

  // Cadet sign-ins are created by the enrolment form, never granted here.
  const assignableRoles = roles.filter((role) => role.code !== "TRAINEE");

  const selectedRole =
    roles.find((role) => role.code === params.role) ?? roles.find((role) => role.code === "PRINCIPAL") ?? roles[0];

  const granted = new Set(selectedRole?.permissions.map((grant) => grant.permission.key) ?? []);
  // The vendor's developer capabilities are not institution appointments and are
  // not shown or grantable here.
  const modules = PERMISSIONS.filter((permission) => permission.module !== "Developer").reduce<
    Record<string, typeof PERMISSIONS>
  >((groups, permission) => {
    (groups[permission.module] ??= []).push(permission);
    return groups;
  }, {});

  return (
    <div>
      <PageHeader
        kicker="Module A · Access control"
        title="Accounts and permissions"
        description="Every account holds named capabilities through a role, at an explicit scope. Grants and revocations are written to the audit trail."
      />

      <nav className="tabs">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.id} href={`/access?tab=${item.id}`} className={`tab ${tab === item.id ? "active" : ""}`}>
              <Icon size={13} /> {item.label}
            </Link>
          );
        })}
      </nav>

      {tab === "accounts" && (
        <>
          <nav className="tabs" aria-label="Account type">
            <Link href="/access?tab=accounts" className={`tab ${!cadetView ? "active" : ""}`}>
              Staff accounts ({staffAccounts})
            </Link>
            <Link href="/access?tab=accounts&view=cadets" className={`tab ${cadetView ? "active" : ""}`}>
              Cadet accounts ({cadetAccounts})
            </Link>
          </nav>

          {!cadetView && (
          <div className="grid-2" style={{ marginBottom: "1rem" }}>
            {can(user, "access.user.create") && (
              <section className="card">
                <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.7rem" }}>
                  <UserPlus size={16} /> Create account
                </h2>
                <ActionForm action={createUser} submitLabel="Create account">
                  <div className="row-2">
                    <div className="field">
                      <label>
                        Full name <span className="req">*</span>
                      </label>
                      <input name="fullName" className="input" required placeholder="Shri. A. B. Patil" />
                    </div>
                    <div className="field">
                      <label>
                        Username <span className="req">*</span>
                      </label>
                      <input name="username" className="input" required placeholder="a.patil" />
                    </div>
                  </div>
                  <div className="row-2">
                    <div className="field">
                      <label>
                        Temporary password <span className="req">*</span>
                      </label>
                      <input name="password" type="password" className="input" required minLength={10} placeholder="At least 10 characters" />
                    </div>
                                      <div className="field">
                    <label>Email</label>
                    <input name="email" type="email" className="input" placeholder="name@ptcakola.gov.in" />
                  </div>
                  </div>
                  <div className="field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem" }}>
                    <input id="forceChangeCreate" name="forceChange" type="checkbox" value="true" defaultChecked />
                    <label htmlFor="forceChangeCreate" style={{ margin: 0, fontWeight: 500, fontSize: "0.82rem" }}>
                      Require password change on first sign-in
                    </label>
                  </div>
                  <div className="row-2">
                    <div className="field">
                      <label>
                        Role <span className="req">*</span>
                      </label>
                      <select name="roleCode" className="select" required defaultValue="CLERK">
                        {assignableRoles.map((role) => (
                          <option key={role.id} value={role.code}>
                            {role.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Scope</label>
                      <select name="scope" className="select" defaultValue="DEPARTMENT">
                        {SCOPES.map((scope) => (
                          <option key={scope} value={scope}>
                            {scope}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label>Department (for department scope)</label>
                    <select name="departmentId" className="select" defaultValue="">
                      <option value="">— none —</option>
                      {departments.map((department) => (
                        <option key={department.id} value={department.id}>
                          {department.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </ActionForm>
              </section>
            )}

            {can(user, "access.user.update") && (
              <section className="card">
                <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.7rem" }}>
                  <KeyRound size={16} /> Grant a role
                </h2>
                <p className="muted small" style={{ marginBottom: "0.7rem" }}>
                  Grants are additive. A second role combines its capabilities with the first.
                </p>
                <ActionForm action={grantRole} submitLabel="Grant role" resetOnSuccess={false}>
                  <div className="field">
                    <label>
                      Account <span className="req">*</span>
                    </label>
                    <select name="userId" className="select" required defaultValue="">
                      <option value="" disabled>
                        Select an account
                      </option>
                      {accounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.fullName} ({account.username})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="row-2">
                    <div className="field">
                      <label>Role</label>
                      <select name="roleCode" className="select" defaultValue="PRINCIPAL">
                        {assignableRoles.map((role) => (
                          <option key={role.id} value={role.code}>
                            {role.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field">
                      <label>Scope</label>
                      <select name="scope" className="select" defaultValue="INSTITUTION">
                        {SCOPES.map((scope) => (
                          <option key={scope} value={scope}>
                            {scope}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label>Department (for department scope)</label>
                    <select name="departmentId" className="select" defaultValue="">
                      <option value="">— none —</option>
                      {departments.map((department) => (
                        <option key={department.id} value={department.id}>
                          {department.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </ActionForm>
              </section>
            )}
          </div>
          )}

          <section className="card">
            <h2 style={{ marginBottom: "0.3rem" }}>
              {cadetView ? "Cadet accounts" : "Staff accounts"} ({accounts.length})
            </h2>
            <p className="muted small" style={{ marginBottom: "0.8rem" }}>
              {cadetView
                ? "Sign-ins generated by the enrolment form, one per cadet. Cadet accounts cannot be created or given roles here; they follow the cadet record."
                : "Staff and officer sign-ins. Cadet accounts are kept in their own register."}
            </p>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Username</th>
                    <th>Roles</th>
                    <th>Status</th>
                    <th className="right">Administration</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.id}>
                      <td>
                        <span className="cell-strong">{account.fullName}</span>
                        {account.email && <span className="cell-sub">{account.email}</span>}
                      </td>
                      <td>
                        <code>{account.username}</code>
                        {cadetView && account.traineeRecord && (
                          <span className="cell-sub">
                            Chest {account.traineeRecord.chestNo} · {account.traineeRecord.batch?.code ?? "—"} ·{" "}
                            {account.traineeRecord.admissionNo}
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="inline">
                          {account.roles.length === 0 && <span className="badge badge-red">NO ROLE</span>}
                          {account.roles.map((assignment) => (
                            <span key={assignment.id} className="badge badge-navy">
                              {assignment.role.name}
                              {assignment.department ? ` · ${assignment.department.name}` : ""}
                              {can(user, "access.user.update") && (
                                <RecordAction
                                  action={revokeRole}
                                  fields={{ assignmentId: assignment.id }}
                                  label="×"
                                  confirmText={`Revoke ${assignment.role.name} from ${account.username}?`}
                                />
                              )}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <span className={account.isActive ? "badge badge-green" : "badge badge-red"}>
                          {account.isActive ? "ACTIVE" : "DISABLED"}
                        </span>
                        {account.lastLoginAt && (
                          <span className="cell-sub">
                            last in {new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(account.lastLoginAt)}
                            {account.lastLoginIp ? ` · ${account.lastLoginIp}` : ""}
                          </span>
                        )}
                        {account.mustChangePassword && (
                          <span className="cell-sub" style={{ color: "#b45309" }}>
                            must change password
                          </span>
                        )}
                        {account.lockedUntil && account.lockedUntil > new Date() && (
                          <span className="cell-sub">locked until {formatDateTime(account.lockedUntil)}</span>
                        )}
                      </td>
                      <td className="right">
                        {can(user, "access.user.update") && (
                          <div className="inline" style={{ justifyContent: "flex-end" }}>
                            {(account.failedLoginCount > 0 || account.lockedUntil) && (
                              <RecordAction
                                action={unlockUser}
                                fields={{ id: account.id }}
                                label="Unlock"
                                variant="outline"
                                confirmText={`Clear the failed sign-in attempts on ${account.username} and unlock it?`}
                              />
                            )}
                            <RecordAction
                              action={setUserActive}
                              fields={{ id: account.id, active: account.isActive ? "false" : "true" }}
                              label={account.isActive ? "Disable" : "Enable"}
                              variant={account.isActive ? "outline" : "primary"}
                              confirmText={
                                account.isActive
                                  ? `Disable ${account.username}? They will be signed out and cannot sign in.`
                                  : `Enable ${account.username}?`
                              }
                            />
                            <details>
                              <summary className="btn btn-outline btn-sm" style={{ display: "inline-flex", cursor: "pointer" }}>
                                Reset password
                              </summary>
                              <div style={{ marginTop: "0.4rem", minWidth: 220 }}>
                                <ActionForm action={resetPassword} submitLabel="Reset" resetOnSuccess={false}>
                                  <input type="hidden" name="userId" value={account.id} />
                                  <div className="field">
                                    <label>New password *</label>
                                    <input name="password" type="password" className="input" required minLength={10} />
                                  </div>
                                  <div className="field" style={{ flexDirection: "row", alignItems: "center", gap: "0.5rem" }}>
                                    <input id="forceChangeReset" name="forceChange" type="checkbox" value="true" defaultChecked />
                                    <label htmlFor="forceChangeReset" style={{ margin: 0, fontWeight: 500, fontSize: "0.82rem" }}>
                                      Require change on next sign-in
                                    </label>
                                  </div>
                                </ActionForm>
                              </div>
                            </details>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === "roles" && selectedRole && (
        <div className="grid-2" style={{ alignItems: "start" }}>
          <section className="card">
            <h2 style={{ marginBottom: "0.7rem" }}>Roles ({roles.length})</h2>
            <ul className="role-list">
              {roles.map((role) => (
                <li key={role.id}>
                  <Link href={`/access?tab=roles&role=${role.code}`} className={`role-item ${role.code === selectedRole.code ? "active" : ""}`}>
                    <strong>{role.name}</strong>
                    <span>
                      {role.code} · {role.scope} · {role.permissions.length} caps · {role._count.users} users
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2>{selectedRole.name}</h2>
                <p className="muted small">{selectedRole.description}</p>
              </div>
              <span className="badge badge-gold">{selectedRole.scope}</span>
            </div>

            {selectedRole.code === "SUPER_ADMIN" ? (
              <p className="muted small">
                The Super Administrator implicitly holds every capability. This role is deliberately not editable so the
                system cannot lose access to its own administration.
              </p>
            ) : (
              Object.entries(modules).map(([module, permissions]) => (
                <div key={module} className="perm-group">
                  <h3>{module}</h3>
                  {permissions.map((permission) => {
                    const has = granted.has(permission.key);
                    return (
                      <div key={permission.key} className="perm-row">
                        <div>
                          <strong>{permission.label}</strong>
                          <code>{permission.key}</code>
                        </div>
                        {can(user, "access.role.manage") ? (
                          <RecordAction
                            action={togglePermission}
                            fields={{ roleId: selectedRole.id, permissionKey: permission.key }}
                            label={has ? "Revoke" : "Grant"}
                            variant={has ? "outline" : "primary"}
                          />
                        ) : (
                          <span className={has ? "badge badge-green" : "badge badge-grey"}>{has ? "GRANTED" : "NOT GRANTED"}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </section>
        </div>
      )}
    </div>
  );
}
