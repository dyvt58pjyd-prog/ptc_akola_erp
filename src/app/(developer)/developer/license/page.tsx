import Link from "next/link";
import { AlertTriangle, KeyRound, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { getLicenseStatus, licenseNotice } from "@/lib/license";
import { getSettings } from "@/lib/settings";
import { hasIssuingKey, privateKeyPath } from "@/lib/vendor-license";
import { activateIssuedLicense } from "@/app/actions/developer";
import { PageHeader } from "@/components/ui";
import DeveloperLicenseForm from "@/components/DeveloperLicenseForm";
import RecordAction from "@/components/RecordAction";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function DeveloperLicensePage() {
  await requireUser();
  const settings = await getSettings();
  const licence = await getLicenseStatus();
  const issuingReady = hasIssuingKey();

  const issued = await prisma.issuedLicense.findMany({
    orderBy: { issuedAt: "desc" },
    take: 100,
  });

  const now = Date.now();

  return (
    <div>
      <PageHeader
        kicker="Developer console · Vendor access"
        title="Licence issuing"
        description="Sign an annual term for a customer installation. A key is bound to one installation ID unless it is issued unbound, and renewal is simply a fresh key with a later expiry."
        actions={
          <Link href="/developer" className="btn btn-outline btn-sm">
            Console overview
          </Link>
        }
      />

      <section className="card" style={{ marginBottom: "1rem" }}>
        <div className="card-head">
          <div>
            <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
              <ShieldCheck size={16} /> Current installation
            </h2>
            <p className="muted small">{licenseNotice(licence, "en")}</p>
          </div>
          <span className="badge badge-navy">{licence.state}</span>
        </div>
        <dl className="license-facts">
          <div className="license-fact">
            <dt>Installation ID</dt>
            <dd>
              <code>{licence.installationId}</code>
            </dd>
          </div>
          <div className="license-fact">
            <dt>Licensed to</dt>
            <dd>{licence.issuedTo ?? "—"}</dd>
          </div>
          <div className="license-fact">
            <dt>Valid until</dt>
            <dd>{licence.expiresAt ? formatDate(licence.expiresAt) : "—"}</dd>
          </div>
          <div className="license-fact">
            <dt>Days remaining</dt>
            <dd>{licence.usingTrial ? `${licence.daysLeft} (evaluation)` : licence.daysLeft}</dd>
          </div>
        </dl>
      </section>

      <section className="card" style={{ marginBottom: "1rem" }}>
        <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.7rem" }}>
          <KeyRound size={16} /> Issue a new key
        </h2>

        {issuingReady ? (
          <DeveloperLicenseForm
            currentInstallationId={licence.installationId}
            defaultPlan={settings["licence.planLabel"]}
            defaultDays={settings["licence.defaultDays"]}
          />
        ) : (
          <div className="alert alert-error">
            <AlertTriangle size={16} />
            <span>
              The signing key is not available on this server. Place the vendor&apos;s Ed25519 private key at{" "}
              <code>{privateKeyPath()}</code>, or set <code>LICENSE_PRIVATE_KEY_PATH</code> or{" "}
              <code>LICENSE_PRIVATE_KEY</code>. Keys cannot be issued until it is present.
            </span>
          </div>
        )}
      </section>

      <section className="card">
        <h2 style={{ marginBottom: "0.3rem" }}>Issued licences ({issued.length})</h2>
        <p className="muted small" style={{ marginBottom: "0.8rem" }}>
          Every key signed here is kept with the customer, installation, term and expiry. “Activate here” installs a key
          on this server; on a customer machine the key is pasted on <code>/license</code>.
        </p>

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Issued to</th>
                <th>Plan</th>
                <th>Installation</th>
                <th>Term</th>
                <th>Valid until</th>
                <th className="right">Status</th>
              </tr>
            </thead>
            <tbody>
              {issued.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty">
                    No key has been issued from this console yet.
                  </td>
                </tr>
              )}
              {issued.map((row) => {
                const expired = row.expiresAt.getTime() <= now;
                const forThisMachine =
                  row.installationId === "*" || row.installationId === licence.installationId;
                return (
                  <tr key={row.id}>
                    <td>
                      <span className="cell-strong">{row.issuedTo}</span>
                      {row.note && <span className="cell-sub">{row.note}</span>}
                    </td>
                    <td>{row.plan}</td>
                    <td>
                      <code>{row.installationId === "*" ? "any machine" : row.installationId}</code>
                    </td>
                    <td>{row.days} days</td>
                    <td>{formatDate(row.expiresAt)}</td>
                    <td className="right">
                      <div className="inline" style={{ justifyContent: "flex-end", gap: "0.35rem" }}>
                        <span className={`badge ${expired ? "badge-red" : "badge-green"}`}>
                          {expired ? "EXPIRED" : "VALID"}
                        </span>
                        {row.activatedAt && <span className="badge badge-navy">ACTIVATED</span>}
                        {!expired && forThisMachine && (
                          <RecordAction
                            action={activateIssuedLicense}
                            fields={{ key: row.key }}
                            label="Activate here"
                            variant="outline"
                            confirmText={`Activate the licence for ${row.issuedTo} on this server? The current term will be replaced.`}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
