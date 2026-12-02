"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Save } from "lucide-react";

export type ActionResult = { success?: boolean; error?: string; message?: string };
export type FormAction = (formData: FormData) => Promise<ActionResult>;

export default function ActionForm({
  action,
  submitLabel,
  children,
  resetOnSuccess = true,
  submitVariant = "primary",
}: {
  action: FormAction;
  submitLabel: string;
  children: React.ReactNode;
  resetOnSuccess?: boolean;
  submitVariant?: "primary" | "accent";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const form = event.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      const result = await action(formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setMessage(result?.message ?? "Saved.");
      if (resetOnSuccess) form.reset();
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={15} /> {error}
        </div>
      )}
      {message && (
        <div className="alert alert-success">
          <CheckCircle2 size={15} /> {message}
        </div>
      )}
      {children}
      <div className="form-actions">
        <button type="submit" className={`btn btn-${submitVariant}`} disabled={pending}>
          <Save size={15} /> {pending ? "Saving…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
