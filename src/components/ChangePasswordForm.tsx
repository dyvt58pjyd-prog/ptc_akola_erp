"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, KeyRound, LockKeyhole } from "lucide-react";
import { changeOwnPassword } from "@/app/actions/auth";

export default function ChangePasswordForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [newPassword, setNewPassword] = useState("");

  const strength = (() => {
    let score = 0;
    if (newPassword.length >= 10) score++;
    if (newPassword.length >= 14) score++;
    if (/[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword)) score++;
    if (/\d/.test(newPassword)) score++;
    if (/[^A-Za-z0-9]/.test(newPassword)) score++;
    return Math.min(score, 5);
  })();
  const strengthLabel = ["Too short", "Weak", "Fair", "Good", "Strong", "Excellent"][strength];
  const strengthColor = ["#dc2626", "#dc2626", "#d97706", "#2563eb", "#16a34a", "#16a34a"][strength];

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await changeOwnPassword(formData);
      if (result && "error" in result) {
        setError(result.error);
        return;
      }
      router.replace(result?.redirectTo ?? "/dashboard");
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="card" style={{ maxWidth: 460 }}>
      <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.4rem" }}>
        <KeyRound size={18} /> Change password
      </h2>
      <p className="muted small" style={{ marginBottom: "1rem" }}>
        Your account is using a temporary password. Choose a new one before continuing.
      </p>

      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      <div className="field">
        <label>
          Current password <span className="req">*</span>
        </label>
        <div className="password-field">
          <input
            name="currentPassword"
            type={showCurrent ? "text" : "password"}
            className="input"
            required
            autoComplete="current-password"
          />
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowCurrent((v) => !v)}
            aria-label={showCurrent ? "Hide password" : "Show password"}
          >
            {showCurrent ? <LockKeyhole size={16} /> : <LockKeyhole size={16} />}
          </button>
        </div>
      </div>

      <div className="field">
        <label>
          New password <span className="req">*</span>
        </label>
        <div className="password-field">
          <input
            name="newPassword"
            type={showNew ? "text" : "password"}
            className="input"
            required
            minLength={10}
            autoComplete="new-password"
            placeholder="At least 10 characters, with a letter and a number"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          {newPassword && (
            <div style={{ marginTop: "0.35rem" }}>
              <div style={{ height: 6, background: "#eef2f7", borderRadius: 999, overflow: "hidden" }}>
                <div style={{ width: `${(strength / 5) * 100}%`, height: "100%", background: strengthColor, transition: "width 0.2s ease" }} />
              </div>
              <span className="tiny" style={{ color: strengthColor, fontWeight: 600 }}>{strengthLabel}</span>
            </div>
          )}
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowNew((v) => !v)}
            aria-label={showNew ? "Hide password" : "Show password"}
          >
            {showNew ? <LockKeyhole size={16} /> : <LockKeyhole size={16} />}
          </button>
        </div>
      </div>

      <div className="field">
        <label>
          Confirm new password <span className="req">*</span>
        </label>
        <input
          name="confirmPassword"
          type="password"
          className="input"
          required
          minLength={10}
          autoComplete="new-password"
        />
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          <CheckCircle2 size={15} /> {pending ? "Saving…" : "Update password"}
        </button>
      </div>
    </form>
  );
}