"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, KeyRound } from "lucide-react";
import { activateLicense } from "@/app/actions/license";

export default function LicenseForm({
  label,
  placeholder,
  submitLabel,
  pendingLabel,
  help,
}: {
  label: string;
  placeholder: string;
  submitLabel: string;
  pendingLabel: string;
  help: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [value, setValue] = useState("");

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await activateLicense(formData);
      if (result && "error" in result) {
        setError(result.error ?? "The licence could not be activated.");
        return;
      }
      setMessage(result?.message ?? "Licence activated.");
      setValue("");
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={16} /> {error}
        </div>
      )}
      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={16} /> {message}
        </div>
      )}

      <div className="field">
        <label htmlFor="licenseKey">
          {label} <span className="req">*</span>
        </label>
        <textarea
          id="licenseKey"
          name="licenseKey"
          className="input license-key"
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
        />
        <p className="tiny muted" style={{ marginTop: "0.35rem" }}>
          {help}
        </p>
      </div>

      <button type="submit" className="btn btn-primary" disabled={pending}>
        <KeyRound size={15} /> {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}
