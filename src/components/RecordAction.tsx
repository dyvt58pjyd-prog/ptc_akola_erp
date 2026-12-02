"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FormAction } from "./ActionForm";

export default function RecordAction({
  action,
  fields,
  label,
  confirmText,
  variant = "outline",
  withNote = false,
  noteRequired = false,
  noteLabel = "Remarks",
}: {
  action: FormAction;
  fields: Record<string, string>;
  label: string;
  confirmText?: string;
  variant?: "primary" | "outline" | "accent";
  withNote?: boolean;
  noteRequired?: boolean;
  noteLabel?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const run = () => {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    const formData = new FormData();
    for (const [key, value] of Object.entries(fields)) formData.set(key, value);
    if (withNote) formData.set("note", note);

    startTransition(async () => {
      const result = await action(formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setNote("");
      router.refresh();
    });
  };

  if (!withNote) {
    return (
      <span className="stack" style={{ gap: "0.2rem" }}>
        <button type="button" className={`btn btn-${variant} btn-sm`} onClick={run} disabled={pending}>
          {pending ? "Working…" : label}
        </button>
        {error && <span className="tiny" style={{ color: "var(--red)" }}>{error}</span>}
      </span>
    );
  }

  return (
    <span className="stack" style={{ gap: "0.3rem", minWidth: 170 }}>
      {!open ? (
        <button type="button" className={`btn btn-${variant} btn-sm`} onClick={() => setOpen(true)} disabled={pending}>
          {label}
        </button>
      ) : (
        <>
          <textarea
            className="textarea"
            rows={2}
            placeholder={noteRequired ? `${noteLabel} (required)` : noteLabel}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <span className="inline">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={run}
              disabled={pending || (noteRequired && note.trim().length < 3)}
            >
              {pending ? "Working…" : "Confirm"}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </span>
          {error && <span className="tiny" style={{ color: "var(--red)" }}>{error}</span>}
        </>
      )}
    </span>
  );
}
