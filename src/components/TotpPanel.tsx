"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { confirmTotpEnrolment, disableTotp, startTotpEnrolment } from "@/app/actions/security";

/**
 * Enrolment and removal of the authenticator second factor. The secret is shown
 * as text (and as an otpauth:// link) so it works without a QR-code dependency;
 * any authenticator app accepts the manual key.
 */
export default function TotpPanel({ enabled }: { enabled: boolean }) {
  const [pending, startTransition] = useTransition();
  const [secret, setSecret] = useState<string | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const begin = () => {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await startTotpEnrolment();
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setSecret(result.secret);
      setUri(result.uri);
    });
  };

  const confirm = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      const result = await confirmTotpEnrolment(formData);
      if (result && "error" in result) {
        setError(result.error ?? "That code was not accepted.");
        return;
      }
      setSecret(null);
      setUri(null);
      setMessage("Two-factor authentication is on. From now on sign-in asks for a code.");
      window.location.reload();
    });
  };

  const stop = (formData: FormData) => {
    setError(null);
    startTransition(async () => {
      const result = await disableTotp(formData);
      if (result && "error" in result) {
        setError(result.error ?? "The password was not accepted.");
        return;
      }
      setMessage("Two-factor authentication is off for this account.");
      window.location.reload();
    });
  };

  if (enabled) {
    return (
      <div>
        <p className="small" style={{ marginBottom: "0.6rem" }}>
          <span className="badge badge-green">
            <ShieldCheck size={12} /> On
          </span>{" "}
          Sign-in asks for a code from your authenticator app after the password.
        </p>
        {message && <div className="alert alert-success">{message}</div>}
        {error && (
          <div className="alert alert-error">
            <AlertTriangle size={15} /> {error}
          </div>
        )}
        <form action={stop}>
          <div className="field">
            <label htmlFor="disable-password">Confirm your password to turn it off</label>
            <input id="disable-password" name="password" type="password" className="input" required autoComplete="current-password" />
          </div>
          <button type="submit" className="btn btn-outline btn-sm" disabled={pending}>
            Turn off two-factor authentication
          </button>
        </form>
      </div>
    );
  }

  return (
    <div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      {!secret ? (
        <>
          <p className="small" style={{ marginBottom: "0.7rem" }}>
            Add a second step to sign-in using any authenticator app (Google Authenticator, Microsoft
            Authenticator, Aegis, 1Password). Highly recommended for Administrative Officer, Principal and
            Developer accounts.
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={begin} disabled={pending}>
            {pending ? "Preparing…" : "Set up two-factor authentication"}
          </button>
        </>
      ) : (
        <>
          <div className="alert alert-info">
            In your authenticator app choose <strong>Add account → Enter a setup key</strong>, then enter:
          </div>
          <dl className="license-facts" style={{ marginBottom: "0.8rem" }}>
            <div className="license-fact">
              <dt>Account</dt>
              <dd>PTC Akola ERP</dd>
            </div>
            <div className="license-fact">
              <dt>Key</dt>
              <dd>
                <code style={{ wordBreak: "break-all" }}>{secret}</code>
              </dd>
            </div>
            <div className="license-fact">
              <dt>Type</dt>
              <dd>Time-based (TOTP), 6 digits, 30 seconds</dd>
            </div>
          </dl>
          {uri && (
            <p className="tiny muted" style={{ marginBottom: "0.7rem", wordBreak: "break-all" }}>
              Or open this link on the device: <code>{uri}</code>
            </p>
          )}
          <form action={confirm}>
            <div className="field">
              <label htmlFor="totp-code">Enter the 6-digit code the app shows</label>
              <input
                id="totp-code"
                name="code"
                className="input"
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>
              Verify and switch on
            </button>
          </form>
        </>
      )}
    </div>
  );
}
