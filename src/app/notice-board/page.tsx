import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Notice board · Maharashtra Police Training Centre, Akola",
  description: "Public announcements from the Maharashtra Police Training Centre, Akola.",
};

export default async function PublicNoticeBoard() {
  const now = new Date();
  const notices = await prisma.announcement.findMany({
    where: {
      isPublic: true,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
    orderBy: { publishedAt: "desc" },
    take: 30,
    select: { id: true, title: true, body: true, publishedAt: true, authorName: true },
  });

  return (
    <main className="public-board">
      <header className="public-head">
        <span className="kicker">Maharashtra Police · Training Directorate</span>
        <h1>Police Training Centre, Akola</h1>
        <p className="muted">Public notice board</p>
      </header>

      {notices.length === 0 ? (
        <p className="card muted">No public notices have been published.</p>
      ) : (
        <ul className="notice-list">
          {notices.map((notice) => (
            <li key={notice.id} className="card notice">
              <div className="notice-meta">
                <span className="badge badge-navy">NOTICE</span>
                <span className="tiny muted">{formatDate(notice.publishedAt)}</span>
              </div>
              <h2>{notice.title}</h2>
              <p>{notice.body}</p>
              <span className="tiny muted">Issued by {notice.authorName}</span>
            </li>
          ))}
        </ul>
      )}

      <footer className="public-foot">
        <p className="tiny muted">
          Only notices cleared for public display appear here. For training, recruitment and administrative queries, contact the
          centre office during working hours.
        </p>
        <Link href="/login" className="btn btn-outline btn-sm">
          Staff sign in
        </Link>
      </footer>
    </main>
  );
}
