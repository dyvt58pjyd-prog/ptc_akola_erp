"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, KeyRound, MessageSquareText } from "lucide-react";
import { completePasswordReset, requestPasswordReset } from "@/app/actions/auth";

/**
 * Two-step self-service reset: ask for a code by username, then swap the
 * password with the code from the SMS. The first answer is deliberately the same
 * whether or not the account exists.
 */
export default function ResetPasswordForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState<"identify" | "reset">("identify");
  const [username, setUsername] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const identify = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    setUsername(String(formData.get("username") ?? "").trim().toLowerCase());

    startTransition(async () => {
      const result = await requestPasswordReset(formData);
      setNotice(result.message);
      setStep("reset");
    });
  };

  const reset = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    formData.set("username", username);

    startTransition(async () => {
      const result = await completePasswordReset(formData);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      router.replace(result.redirectTo);
    });
  };

  if (step === "reset") {
    return (
      <form onSubmit={reset}>
        {notice && (
          <div className="alert alert-info">
            <MessageSquareText size={15} /> {notice}
          </div>
        )}
        {error && (
          <div className="alert alert-error">
            <AlertTriangle size={16} /> {error}
          </div>
        )}

        <div className="field">
          <label htmlFor="code">
            Code from the SMS <span className="req">*</span>
          </label>
          <input
            id="code"
            name="code"
            className="input"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            style={{ letterSpacing: "0.3em", fontWeight: 700 }}
          />
        </div>
        <div className="field">
          <label htmlFor="newPassword">
            New password <span className="req">*</span>
          </label>
          <input
            id="newPassword"
            name="newPassword"
            type="password"
            className="input"
            required
            minLength={10}
            autoComplete="new-password"
          />
          <p className="tiny muted">At least 10 characters, with a letter and a number.</p>
        </div>
        <div className="field">
          <label htmlFor="confirmPassword">
            Confirm new password <span className="req">*</span>
          </label>
          <input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            className="input"
            required
            minLength={10}
            autoComplete="new-password"
          />
        </div>

        <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={pending}>
          <KeyRound size={16} /> {pending ? "Saving…" : "Set new password"}
        </button>
        <button
          type="button"
          className="btn btn-outline btn-block btn-sm"
          style={{ marginTop: "0.5rem" }}
          onClick={() => {
            setStep("identify");
            setError(null);
            setNotice(null);
          }}
        >
          <ArrowLeft size={13} /> Use a different username
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={identify}>
      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={16} /> {error}
        </div>
      )}
      <div className="field">
        <label htmlFor="username">
          Username <span className="req">*</span>
        </label>
        <input
          id="username"
          name="username"
          className="input"
          required
          autoComplete="username"
          autoCapitalize="none"
          placeholder="e.g. admin, principal, 70-14"
        />
        <p className="tiny muted">
          The reset code is sent by SMS to the mobile number on your staff or cadet record.
        </p>
      </div>
      <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={pending}>
        <KeyRound size={16} /> {pending ? "Sending…" : "Send reset code"}
      </button>
      <p className="tiny muted" style={{ marginTop: "0.7rem" }}>
        No mobile number on record, or no SMS arrives? The Administrative Officer can reset the password
        from Access control — Accounts.
      </p>
    </form>
  );
}
