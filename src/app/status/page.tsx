import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Clock3, KeyRound } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { readSession } from "@/lib/session";
import { signOut } from "@/app/actions/auth";
import { formatDateTime } from "@/lib/format";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import { getLocale, phrase } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Application status · Police Training Centre, Akola",
};

export default async function ApplicationStatusPage() {
  const session = await readSession();
  if (!session) redirect("/login");

  const locale = await getLocale();

  const trainee = await prisma.trainee.findUnique({ where: { userId: session.userId }, select: { id: true } });
  if (trainee) redirect("/my");

  const application = await prisma.enrollment.findFirst({
    where: { userId: session.userId },
    orderBy: { createdAt: "desc" },
    select: {
      reference: true,
      chestNo: true,
      fullName: true,
      username: true,
      status: true,
      decisionNote: true,
      createdAt: true,
      preferredBatch: { select: { number: true, code: true, name: true } },
    },
  });

  return (
    <main className="public-board">
      <header className="public-head">
        <div className="public-head-top">
          <span className="kicker">{phrase(locale, "Maharashtra Police · Training Directorate")}</span>
          <LocaleSwitcher locale={locale} />
        </div>
        <h1>Police Training Centre, Akola</h1>
        <p className="muted">पोलीस प्रशिक्षण केंद्र, अकोला</p>
      </header>

      <section className="card">
        <p className="inline" style={{ color: "var(--navy)", fontWeight: 700, marginBottom: "0.5rem" }}>
          <Clock3 size={18} /> {phrase(locale, "Application under review")} / अर्ज पडताळणीत आहे
        </p>

        {application ? (
          <>
            <p className="small">
              {application.fullName} · chest {application.chestNo} ·{" "}
              {application.preferredBatch
                ? application.preferredBatch.number
                  ? `Batch ${application.preferredBatch.number}`
                  : application.preferredBatch.code
                : "No batch"}
            </p>

            <dl className="profile-grid" style={{ marginTop: "0.7rem" }}>
              <div>
                <dt>{phrase(locale, "Reference")}</dt>
                <dd>
                  <code>{application.reference}</code>
                </dd>
              </div>
              <div>
                <dt>{phrase(locale, "Status")}</dt>
                <dd>
                  <span className={application.status === "REJECTED" ? "badge badge-red" : "badge badge-gold"}>
                    {application.status}
                  </span>
                </dd>
              </div>
              <div>
                <dt>{phrase(locale, "Username")}</dt>
                <dd>
                  <code>{application.username ?? "—"}</code>
                </dd>
              </div>
              <div>
                <dt>{phrase(locale, "Password")}</dt>
                <dd>{phrase(locale, "Your registered mobile number")}</dd>
              </div>
              <div>
                <dt>{phrase(locale, "Submitted")}</dt>
                <dd>{formatDateTime(application.createdAt)}</dd>
              </div>
            </dl>

            <p className="small muted" style={{ marginTop: "0.7rem" }}>
              {application.status === "REJECTED"
                ? application.decisionNote ?? "The centre office has rejected this application."
                : "The centre office verifies every application. Your attendance, results and leave open in the cadet portal as soon as you are admitted into a batch."}
            </p>
          </>
        ) : (
          <p className="small muted">
            No enrolment application is linked to this sign-in. Contact the centre office.
          </p>
        )}

        <div className="inline" style={{ marginTop: "1rem" }}>
          <form action={signOut}>
            <button type="submit" className="btn btn-outline btn-sm">
              {phrase(locale, "Sign out")}
            </button>
          </form>
          <Link href="/enroll" className="btn btn-ghost btn-sm">
            <KeyRound size={13} /> {phrase(locale, "Enrolment form")}
          </Link>
        </div>
      </section>
    </main>
  );
}
