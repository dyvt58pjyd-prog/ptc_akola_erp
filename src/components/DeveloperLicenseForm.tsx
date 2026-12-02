"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Copy, KeyRound, ShieldCheck } from "lucide-react";
import { issueLicense, type IssueLicenseResult } from "@/app/actions/developer";

type Issued = Extract<IssueLicenseResult, { success: true }>;

export default function DeveloperLicenseForm({
  currentInstallationId,
  defaultPlan,
  defaultDays,
}: {
  currentInstallationId: string;
  defaultPlan: string;
  defaultDays: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [copied, setCopied] = useState(false);
  const [unbound, setUnbound] = useState(false);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIssued(null);
    setCopied(false);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await issueLicense(formData);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setIssued(result);
      router.refresh();
    });
  };

  const copy = async () => {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.key);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Could not copy automatically. Select the key and copy it by hand.");
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={16} /> {error}
        </div>
      )}

      {issued && (
        <div className="alert alert-success">
          <ShieldCheck size={16} /> {issued.message}
        </div>
      )}

      {issued && (
        <div className="field">
          <label htmlFor="issuedKey">Licence key for {issued.issuedTo}</label>
          <textarea
            id="issuedKey"
            className="input license-key"
            readOnly
            value={issued.key}
            onFocus={(event) => event.currentTarget.select()}
          />
          <div className="inline" style={{ marginTop: "0.45rem" }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={copy}>
              <Copy size={13} /> {copied ? "Copied" : "Copy key"}
            </button>
            <span className="tiny muted">
              Valid until {new Date(issued.expiresAt).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" })} ·{" "}
              {issued.installationId === "*" ? "runs on any machine" : issued.installationId}
            </span>
          </div>
        </div>
      )}

      <div className="row-2">
        <div className="field">
          <label htmlFor="issuedTo">
            Licensed to <span className="req">*</span>
          </label>
          <input
            id="issuedTo"
            name="issuedTo"
            className="input"
            required
            placeholder="Police Training Centre, …"
            defaultValue={issued?.issuedTo ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor="plan">Plan label</label>
          <input id="plan" name="plan" className="input" defaultValue={defaultPlan} maxLength={80} />
        </div>
      </div>

      <div className="row-2">
        <div className="field">
          <label htmlFor="days">
            Term in days <span className="req">*</span>
          </label>
          <input
            id="days"
            name="days"
            type="number"
            className="input"
            min={1}
            max={3650}
            step={1}
            required
            defaultValue={defaultDays}
          />
          <p className="tiny muted">365 days is one annual term; renewal issues a fresh key.</p>
        </div>
        <div className="field">
          <label htmlFor="installationId">Installation ID</label>
          <input
            id="installationId"
            name="installationId"
            className="input"
            defaultValue={currentInstallationId}
            disabled={unbound}
            spellCheck={false}
          />
          <label className="tiny" style={{ display: "flex", gap: "0.4rem", marginTop: "0.4rem", alignItems: "center" }}>
            <input type="checkbox" name="unbound" checked={unbound} onChange={(event) => setUnbound(event.target.checked)} />
            Runs on any machine (no installation binding)
          </label>
        </div>
      </div>

      <div className="field">
        <label htmlFor="note">Note (internal)</label>
        <input id="note" name="note" className="input" placeholder="Purchase order, contact person, remarks…" />
      </div>

      <button type="submit" className="btn btn-primary" disabled={pending}>
        <KeyRound size={15} /> {pending ? "Signing…" : "Issue licence key"}
      </button>
    </form>
  );
}
