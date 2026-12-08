import { FileText, Paperclip } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { can, type CurrentUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import { deleteAttachment, uploadAttachment } from "@/app/actions/attachments";

const READERS: Record<string, string> = {
  trainee: "trainee.read",
  staff: "staff.read",
  disciplinary: "discipline.read",
  medical: "medical.read",
};

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Documents for one record. The list never selects the file bytes, so a page
 * with attachments stays light; each link goes through the authenticated
 * `/api/attachment/<id>` route, which re-checks the capability on every open.
 */
export default async function Attachments({
  entityType,
  entityId,
  user,
  title = "Documents",
}: {
  entityType: "trainee" | "staff" | "disciplinary" | "medical";
  entityId: string;
  user: CurrentUser;
  title?: string;
}) {
  const permission = READERS[entityType];
  if (!permission || !can(user, permission)) return null;

  const files = await prisma.attachment.findMany({
    where: { entityType, entityId },
    orderBy: { createdAt: "desc" },
    select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true, uploadedByName: true },
  });

  return (
    <section className="card" style={{ marginTop: "1rem" }}>
      <div className="card-head">
        <div>
          <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
            <Paperclip size={16} /> {title}
          </h2>
          <p className="muted small">
            Certificates, orders and scanned papers kept with this record. Files are private: only accounts
            that may read this register can open them.
          </p>
        </div>
        <span className="badge badge-grey">{files.length}</span>
      </div>

      {files.length === 0 ? (
        <p className="muted small" style={{ marginBottom: "0.8rem" }}>
          No documents attached yet.
        </p>
      ) : (
        <div className="table-wrap" style={{ marginBottom: "0.8rem" }}>
          <table className="data">
            <thead>
              <tr>
                <th>Document</th>
                <th>Type</th>
                <th>Size</th>
                <th>Added</th>
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {files.map((file) => (
                <tr key={file.id}>
                  <td>
                    <a href={`/api/attachment/${file.id}`} target="_blank" rel="noreferrer" className="cell-strong">
                      <FileText size={13} /> {file.fileName}
                    </a>
                  </td>
                  <td className="tiny muted">{file.mimeType}</td>
                  <td className="tiny">{size(file.size)}</td>
                  <td className="tiny">
                    {formatDateTime(file.createdAt)}
                    <span className="cell-sub">{file.uploadedByName ?? "—"}</span>
                  </td>
                  <td className="right">
                    <RecordAction
                      action={deleteAttachment}
                      fields={{ id: file.id }}
                      label="Remove"
                      confirmText={`Remove ${file.fileName} from this record?`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ActionForm action={uploadAttachment} submitLabel="Attach document">
        <input type="hidden" name="entityType" value={entityType} />
        <input type="hidden" name="entityId" value={entityId} />
        <div className="row-2">
          <div className="field">
            <label htmlFor={`label-${entityId}`}>Document name</label>
            <input id={`label-${entityId}`} name="label" className="input" placeholder="e.g. Medical fitness certificate" />
          </div>
          <div className="field">
            <label htmlFor={`file-${entityId}`}>File</label>
            <input id={`file-${entityId}`} name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="input" required />
          </div>
        </div>
        <p className="tiny muted">PDF, JPEG, PNG or WebP · up to 5 MB.</p>
      </ActionForm>
    </section>
  );
}
