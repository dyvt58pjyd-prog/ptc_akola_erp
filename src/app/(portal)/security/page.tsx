import Link from "next/link";
import { KeyRound, ShieldCheck, Fingerprint, ScrollText } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import TotpPanel from "@/components/TotpPanel";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

/**
 * The account holder's own security page: second factor, password, and the last
 * few security events on this account. It is available to every signed-in
 * account, including cadets, because the second factor is worth having there too.
 */
export default async function SecurityPage() {
  const user = await requireUser();
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      totpEnabledAt: true,
      lastLoginAt: true,
      lastLoginIp: true,
      failedLoginCount: true,
      lockedUntil: true,
      mustChangePassword: true,
    },
  });

  const events = await prisma.auditLog.findMany({
    where: {
      entityType: "User",
      entityId: user.id,
      action: { in: ["LOGIN", "LOGIN_FAILED", "LOGIN_TOTP_FAILED", "CHANGE_PASSWORD", "PASSWORD_RESET", "ENABLE_2FA", "DISABLE_2FA"] },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  const enabled = Boolean(account?.totpEnabledAt);

  return (
    <div>
      <PageHeader
        kicker="Your account"
        title="Security"
        description="Second factor, password and recent security activity for your own sign-in."
        actions={
          <Link href="/change-password" className="btn btn-outline btn-sm">
            <KeyRound size={13} /> Change password
          </Link>
        }
      />

      <div className="grid-2" style={{ alignItems: "start" }}>
        <section className="card">
          <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.6rem" }}>
            <Fingerprint size={16} /> Two-factor authentication
          </h2>
          <TotpPanel enabled={enabled} />
        </section>

        <section className="card">
          <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.6rem" }}>
            <ShieldCheck size={16} /> This sign-in
          </h2>
          <dl className="license-facts">
            <div className="license-fact">
              <dt>Username</dt>
              <dd>
                <code>{user.username}</code>
              </dd>
            </div>
            <div className="license-fact">
              <dt>Last sign-in</dt>
              <dd>{formatDateTime(account?.lastLoginAt)}</dd>
            </div>
            <div className="license-fact">
              <dt>Last network</dt>
              <dd>{account?.lastLoginIp ?? "—"}</dd>
            </div>
            <div className="license-fact">
              <dt>Failed attempts</dt>
              <dd>{account?.failedLoginCount ?? 0}</dd>
            </div>
            <div className="license-fact">
              <dt>Lock</dt>
              <dd>{account?.lockedUntil ? `Until ${formatDateTime(account.lockedUntil)}` : "Not locked"}</dd>
            </div>
            <div className="license-fact">
              <dt>Password change</dt>
              <dd>{account?.mustChangePassword ? "Required before continuing" : "Up to date"}</dd>
            </div>
          </dl>
          <p className="tiny muted" style={{ marginTop: "0.6rem" }}>
            Reduction of a lost phone or a locked account is handled by the Administrative Officer.
          </p>
        </section>
      </div>

      <section className="card">
        <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.6rem" }}>
          <ScrollText size={16} /> Recent security activity
        </h2>
        {events.length === 0 ? (
          <p className="muted small">No security events recorded on this account yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Action</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td className="nowrap tiny">{formatDateTime(event.createdAt)}</td>
                    <td>
                      <span className="badge badge-grey">{event.action}</span>
                    </td>
                    <td className="small">{event.summary ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
