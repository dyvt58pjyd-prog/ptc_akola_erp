import Link from "next/link";
import { DatabaseBackup, Download, KeyRound, Settings, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getLicenseStatus, licenseNotice, type LicenseState } from "@/lib/license";
import { getSettings } from "@/lib/settings";
import { hasIssuingKey } from "@/lib/vendor-license";
import { PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import { pruneSecurityHistory } from "@/app/actions/developer";
import { getLocale, phrase } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

const BADGE: Record<LicenseState, string> = {
  ACTIVE: "badge-green",
  EXPIRING: "badge-gold",
  GRACE: "badge-gold",
  TRIAL: "badge-navy",
  EXPIRED: "badge-red",
  INVALID: "badge-red",
};

export default async function DeveloperOverviewPage() {
  await requireUser();
  const locale = await getLocale();
  const settings = await getSettings();
  const licence = await getLicenseStatus();

  const [accounts, audits, issued, attempts, failedSms, twoFactorAccounts] = await Promise.all([
    prisma.user.count(),
    prisma.auditLog.count(),
    prisma.issuedLicense.count(),
    prisma.loginAttempt.count(),
    prisma.smsMessage.count({ where: { status: "FAILED" } }),
    prisma.user.count({ where: { totpEnabledAt: { not: null } } }),
  ]);

  const facts = [
    { label: "Licensed to", value: licence.issuedTo ?? (licence.usingTrial ? "Evaluation period" : "Not assigned") },
    { label: "Plan", value: licence.plan ?? "—" },
    { label: "Valid until", value: licence.expiresAt ? formatDate(licence.expiresAt) : "—" },
    { label: "Days remaining", value: String(licence.daysLeft) },
    { label: "Installation ID", value: licence.installationId },
    { label: "Issuing key", value: hasIssuingKey() ? "Loaded on this server" : "Not installed on this server" },
  ];

  return (
    <div>
      <PageHeader
        kicker="Developer console · Vendor access"
        title="System overview"
        description="Machine identity, licence state and application settings. This console is the vendor's own seat — it is separate from the Principal/SP command login and holds no institution register, approval or gate-pass power."
        actions={
          <Link href="/developer/license" className="btn btn-primary btn-sm">
            <KeyRound size={14} /> Issue a licence
          </Link>
        }
      />

      <div className="grid-2" style={{ alignItems: "start", marginBottom: "1rem" }}>
        <section className="card">
          <div className="card-head">
            <div>
              <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                <ShieldCheck size={16} /> Licence on this server
              </h2>
              <p className="muted small">{licenseNotice(licence, locale)}</p>
            </div>
            <span className={`badge ${BADGE[licence.state]}`}>{licence.state}</span>
          </div>

          <dl className="license-facts">
            {facts.map((fact) => (
              <div className="license-fact" key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>

          <div className="inline" style={{ marginTop: "0.9rem" }}>
            <Link href="/developer/license" className="btn btn-outline btn-sm">
              <KeyRound size={13} /> Licence issuing
            </Link>
          </div>
        </section>

        <section className="card">
          <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.6rem" }}>
            <Settings size={16} /> Institution
          </h2>
          <p className="small" style={{ marginBottom: "0.15rem" }}>
            <strong>{settings["institution.name.en"]}</strong>
          </p>
          <p className="muted small">{settings["institution.name.mr"]}</p>
          <p className="muted small" style={{ marginTop: "0.5rem" }}>
            {settings["institution.address.en"]}
          </p>
          <p className="muted small">
            {settings["institution.email"]}
            {settings["institution.phone"] ? ` · ${settings["institution.phone"]}` : ""}
          </p>
          <p className="muted small" style={{ marginTop: "0.6rem" }}>
            Support: {settings["vendor.name"] || "—"}
            {settings["vendor.email"] ? ` · ${settings["vendor.email"]}` : ""}
            {settings["vendor.phone"] ? ` · ${settings["vendor.phone"]}` : ""}
          </p>
          <div className="inline" style={{ marginTop: "0.8rem" }}>
            <Link href="/developer/settings" className="btn btn-outline btn-sm">
              <Settings size={13} /> {phrase(locale, "Application settings")}
            </Link>
          </div>
        </section>
      </div>

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ marginBottom: "0.7rem" }}>System</h2>
        <div className="grid-2">
          <Stat label="User accounts" value={accounts} hint="All logins in this installation" tone="navy" />
          <Stat label="Audit entries" value={audits} hint="Append-only trail" tone="navy" />
          <Stat
            label="Licences issued"
            value={issued}
            hint="From this console"
            tone={issued > 0 ? "good" : "warn"}
          />
          <Stat label="Licence days left" value={licence.daysLeft} hint={licence.plan ?? "No plan"} tone="navy" />
        </div>
      </section>

      <section className="card" style={{ marginBottom: "1rem" }}>
        <div className="card-head">
          <div>
            <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
              <DatabaseBackup size={16} /> Data &amp; retention
            </h2>
            <p className="muted small">
              Take an off-site copy of the installation&apos;s records before an upgrade. Credentials, two-factor
              secrets and the binary contents of photographs and documents are excluded by design — restore
              those from the database provider&apos;s own backup.
            </p>
          </div>
          <a href="/api/developer/backup" className="btn btn-outline btn-sm">
            <Download size={13} /> Download JSON backup
          </a>
        </div>

        <div className="grid-2" style={{ marginBottom: "0.9rem" }}>
          <Stat label="Sign-in attempts logged" value={attempts} hint="Operational telemetry" tone="navy" />
          <Stat label="Failed SMS rows" value={failedSms} hint="Retained for the outbox register" tone={failedSms > 0 ? "warn" : "good"} />
          <Stat label="Accounts with 2FA" value={twoFactorAccounts} hint="Authenticator-app second factor" tone={twoFactorAccounts > 0 ? "good" : "warn"} />
          <Stat label="Audit entries" value={audits} hint="Never pruned" tone="navy" />
        </div>

        <ActionForm action={pruneSecurityHistory} submitLabel="Prune old entries" submitVariant="accent">
          <div className="field" style={{ maxWidth: 260 }}>
            <label htmlFor="days">Keep the security log for (days)</label>
            <input id="days" name="days" type="number" className="input" min={30} max={3650} defaultValue={180} />
            <p className="tiny muted">
              Deletes sign-in attempts and failed SMS rows older than this. The append-only audit trail is never
              touched.
            </p>
          </div>
        </ActionForm>
      </section>

      <div className="grid-2" style={{ alignItems: "start" }}>
        <section className="card">
          <h2 style={{ marginBottom: "0.6rem" }}>Console</h2>
          <ul className="license-steps" style={{ marginTop: 0, paddingLeft: "1.1rem" }}>
            <li>
              <Link href="/developer/license">Issue licence keys</Link> and keep the register of what was sold.
            </li>
            <li>
              <Link href="/developer/settings">Application settings</Link> — institution identity, support contacts and
              licence defaults.
            </li>
            <li>
              <Link href="/developer/license">Activate a key</Link> on this server, or let the customer paste it on the
              licence screen.
            </li>
          </ul>
        </section>

        <section className="card">
          <h2 style={{ marginBottom: "0.6rem" }}>Access boundary</h2>
          <p className="muted small">
            The developer seat is a vendor login, not a police rank. It is deliberately kept out of the Principal/SP
            profile: it cannot sanction leave, issue gate passes, join the Administrative Officer registrations, or read
            the institution&apos;s trainee, staff, medical, disciplinary or financial registers.
          </p>
          <p className="tiny muted" style={{ marginTop: "0.6rem" }}>
            Sign in with an institutional account for ERP work.
          </p>
        </section>
      </div>
    </div>
  );
}
