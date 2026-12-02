"use client";

import { useState } from "react";
import ActionForm from "./ActionForm";
import { approveEnrollment } from "@/app/actions/enrollment";

export type ApproveBatch = {
  id: string;
  code: string;
  number?: string | null;
  used: number;
  capacity: number;
  squads: { id: string; name: string }[];
};

export default function EnrollmentApproveForm({
  enrollmentId,
  batches,
  defaultBatchId,
  suggestedSquad,
}: {
  enrollmentId: string;
  batches: ApproveBatch[];
  defaultBatchId?: string | null;
  suggestedSquad?: string | null;
}) {
  const initial = defaultBatchId && batches.some((batch) => batch.id === defaultBatchId)
    ? defaultBatchId
    : batches[0]?.id ?? "";
  const [batchId, setBatchId] = useState(initial);
  const batch = batches.find((row) => row.id === batchId);
  const suggested = batch?.squads.find(
    (squad) => squad.name.toLowerCase() === (suggestedSquad ?? "").toLowerCase()
  );

  return (
    <ActionForm action={approveEnrollment} submitLabel="Admit recruit" resetOnSuccess={false}>
      <input type="hidden" name="id" value={enrollmentId} />
      <div className="row-2" style={{ maxWidth: 520 }}>
        <div className="field" style={{ marginBottom: "0.5rem" }}>
          <label>Admit into batch</label>
          <select
            name="batchId"
            className="select"
            required
            value={batchId}
            onChange={(event) => setBatchId(event.target.value)}
          >
            {batches.map((row) => (
              <option key={row.id} value={row.id}>
                {row.number ? `Batch ${row.number}` : row.code} — {row.used}/{row.capacity} trainees
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ marginBottom: "0.5rem" }}>
          <label>Squad</label>
          <select
            name="squadId"
            className="select"
            defaultValue={suggested?.id ?? ""}
            key={batchId}
          >
            <option value="">— assign later —</option>
            {(batch?.squads ?? []).map((squad) => (
              <option key={squad.id} value={squad.id}>
                Squad {squad.name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </ActionForm>
  );
}
