import Link from "next/link";
import type { Metadata } from "next";
import { CheckCircle2, KeyRound } from "lucide-react";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Enrolment received · Police Training Centre, Akola",
};

export default async function EnrollSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const { ref } = await searchParams;
  const application = ref
    ? await prisma.enrollment.findUnique({
        where: { reference: ref },
        select: {
          reference: true,
          username: true,
          chestNo: true,
          status: true,
          preferredBatch: { select: { number: true, code: true, name: true } },
        },
      })
    : null;

  return (
    <main className="public-board">
      <header className="public-head">
        <span className="kicker">Maharashtra Police · Training Directorate</span>
        <h1>Police Training Centre, Akola</h1>
        <p className="muted">पोलीस प्रशिक्षण केंद्र, अकोला</p>
      </header>

      <section className="card">
        <p className="inline" style={{ color: "var(--green)", fontWeight: 700, marginBottom: "0.5rem" }}>
          <CheckCircle2 size={20} /> Application received / अर्ज प्राप्त झाला
        </p>

        {ref ? (
          <>
            <p className="small">
              Your enrolment application has been recorded with reference number:
            </p>
            <p style={{ fontSize: "1.35rem", fontWeight: 800, letterSpacing: "0.03em", margin: "0.4rem 0 0.8rem" }}>
              {ref}
            </p>
          </>
        ) : (
          <p className="small">Your enrolment application has been recorded.</p>
        )}

        {application?.username && (
          <div className="enroll-credentials">
            <p className="inline" style={{ fontWeight: 700, marginBottom: "0.4rem" }}>
              <KeyRound size={16} /> Your cadet sign-in / तुमचे लॉगिन
            </p>
            <dl className="profile-grid">
              <div>
                <dt>Username</dt>
                <dd>
                  <code>{application.username}</code>
                </dd>
              </div>
              <div>
                <dt>Password</dt>
                <dd>Your 10-digit mobile number</dd>
              </div>
              <div>
                <dt>Batch</dt>
                <dd>
                  {application.preferredBatch
                    ? `${application.preferredBatch.number ? `Batch ${application.preferredBatch.number}` : application.preferredBatch.code} — ${application.preferredBatch.name}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{application.status}</dd>
              </div>
            </dl>
            <p className="tiny muted" style={{ marginTop: "0.5rem" }}>
              Keep the username and the mobile number safe. You can sign in straight away to see your
              application; attendance, results and leave open once the centre admits you into the batch.
            </p>
          </div>
        )}

        <p className="small muted" style={{ marginTop: "0.8rem" }}>
          Note this reference for all future correspondence. The centre office will verify your
          particulars and, if approved, allot an admission number. Submitting this form does not by
          itself confirm admission.
        </p>
        <p className="small muted">
          हा संदर्भ क्रमांक जपून ठेवा. कार्यालयीन पडताळणीनंतर प्रवेश क्रमांक निश्चित केला जाईल.
        </p>

        <div className="inline" style={{ marginTop: "1rem" }}>
          <Link href="/login" className="btn btn-primary btn-sm">
            Sign in with these details
          </Link>
          <Link href="/enroll" className="btn btn-outline btn-sm">
            Submit another application
          </Link>
        </div>
      </section>
    </main>
  );
}
