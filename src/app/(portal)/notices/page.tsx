import Link from "next/link";
import { Megaphone, Radio } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/auth";
import { EmptyRow, PageHeader, Stat } from "@/components/ui";
import ActionForm from "@/components/ActionForm";
import RecordAction from "@/components/RecordAction";
import { createAnnouncement, setAnnouncementVisibility } from "@/app/actions/notices";
import { formatDate, formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function NoticesPage() {
  const user = await requirePermission("notice.read");

  const [announcements, batches] = await Promise.all([
    prisma.announcement.findMany({
      orderBy: [{ publishedAt: "desc" }],
      include: { batch: { select: { code: true } } },
    }),
    prisma.batch.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
  ]);

  const now = new Date();
  const live = announcements.filter((item) => !item.expiresAt || item.expiresAt > now).length;
  const publicCount = announcements.filter((item) => item.isPublic).length;

  return (
    <div>
      <PageHeader
        kicker="Module N · Communication"
        title="Announcements"
        description="Internal notices by audience, plus a public board for notices that may be displayed outside the training centre."
        actions={
          <Link href="/notice-board" className="btn btn-outline btn-sm">
            <Radio size={13} /> Public board
          </Link>
        }
      />

      <div className="stat-grid">
        <Stat label="Announcements" value={announcements.length} hint="All notices" icon={<Megaphone size={17} />} />
        <Stat label="Live" value={live} hint="Not yet expired" tone="good" />
        <Stat label="Public" value={publicCount} hint="Visible on the public board" tone={publicCount > 0 ? "warn" : "navy"} />
      </div>

      {can(user, "notice.manage") && (
        <section className="card" style={{ marginBottom: "1rem" }}>
          <h2 style={{ marginBottom: "0.7rem" }}>Publish an announcement</h2>
          <ActionForm action={createAnnouncement} submitLabel="Publish">
            <div className="field">
              <label>
                Title <span className="req">*</span>
              </label>
              <input name="title" className="input" required minLength={4} placeholder="Revised drill timings" />
            </div>
            <div className="field">
              <label>
                Body <span className="req">*</span>
              </label>
              <textarea name="body" className="textarea" rows={3} required minLength={10} placeholder="What everyone needs to know." />
            </div>
            <div className="row-3">
              <div className="field">
                <label>Audience</label>
                <select name="audience" className="select" defaultValue="ALL">
                  <option value="ALL">Everyone</option>
                  <option value="TRAINEE">Trainees</option>
                  <option value="STAFF">Staff</option>
                  <option value="TRAINER">Instructors</option>
                  <option value="BATCH">A single batch</option>
                </select>
              </div>
              <div className="field">
                <label>Batch (if audience is one batch)</label>
                <select name="batchId" className="select" defaultValue="">
                  <option value="">— none —</option>
                  {batches.map((batch) => (
                    <option key={batch.id} value={batch.id}>
                      {batch.code} — {batch.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Expires on</label>
                <input name="expiresAt" type="date" className="input" />
              </div>
            </div>
            <label className="inline small">
              <input type="checkbox" name="isPublic" /> Also display on the public notice board
            </label>
            <p className="tiny muted" style={{ marginTop: "0.3rem" }}>
              The public board is readable without signing in. Publish only what is meant for the outside world.
            </p>
          </ActionForm>
        </section>
      )}

      <section className="card">
        <h2 style={{ marginBottom: "0.8rem" }}>Announcement log</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Published</th>
                <th>Announcement</th>
                <th>Audience</th>
                <th>Expires</th>
                <th>Visibility</th>
                <th className="right">Action</th>
              </tr>
            </thead>
            <tbody>
              {announcements.length === 0 ? (
                <EmptyRow colSpan={6} message="No announcements yet." />
              ) : (
                announcements.map((item) => {
                  const expired = item.expiresAt && item.expiresAt <= now;
                  return (
                    <tr key={item.id}>
                      <td className="nowrap small">{formatDateTime(item.publishedAt ?? item.createdAt)}</td>
                      <td>
                        <span className="cell-strong">{item.title}</span>
                        <span className="cell-sub">{item.body}</span>
                      </td>
                      <td>
                        <span className="badge badge-navy">{item.audience}</span>
                        {item.batch && <span className="cell-sub">{item.batch.code}</span>}
                      </td>
                      <td className="nowrap small">{item.expiresAt ? formatDate(item.expiresAt) : "—"}</td>
                      <td>
                        <span className={item.isPublic ? "badge badge-gold" : "badge badge-grey"}>
                          {item.isPublic ? "PUBLIC" : "INTERNAL"}
                        </span>
                        {expired && <span className="cell-sub">expired</span>}
                      </td>
                      <td className="right">
                        {can(user, "notice.manage") && (
                          <RecordAction
                            action={setAnnouncementVisibility}
                            fields={{ id: item.id, isPublic: item.isPublic ? "false" : "true" }}
                            label={item.isPublic ? "Make internal" : "Make public"}
                            confirmText={item.isPublic ? undefined : "Show this announcement on the public board?"}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
