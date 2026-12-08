import Link from "next/link";
import type { Metadata } from "next";
import { BadgeCheck, Camera, Clock3, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import ActionForm from "@/components/ActionForm";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import { submitStaffRegistration } from "@/app/actions/staff-registration";
import { DESIGNATION_OPTIONS } from "@/lib/staff-hierarchy";
import { getLocale, phrase } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Staff registration · Police Training Centre, Akola",
  description: "कर्मचारी नोंदणी — staff self-registration for Police Training Centre, Akola.",
};

export default async function StaffRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; done?: string }>;
}) {
  const { token = "", done } = await searchParams;
  const locale = await getLocale();

  const departments = await prisma.department.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const header = (
    <header className="public-head">
      <div className="public-head-top">
        <span className="kicker">{phrase(locale, "Maharashtra Police · Training Directorate")}</span>
        <LocaleSwitcher locale={locale} />
      </div>
      <h1>Police Training Centre, Akola</h1>
      <p className="muted">पोलीस प्रशिक्षण केंद्र, अकोला</p>
    </header>
  );

  /* ----------------------------------------------------------- submitted */
  if (done) {
    const application = await prisma.staffRegistration.findFirst({
      where: { reference: done },
      select: { reference: true, fullName: true, designation: true, mobile: true, status: true, createdAt: true },
    });

    return (
      <main className="public-board">
        {header}
        <section className="card">
          <p className="inline" style={{ color: "var(--green)", fontWeight: 700, marginBottom: "0.55rem" }}>
            <BadgeCheck size={18} /> Registration submitted / नोंदणी सादर झाली
          </p>
          {application ? (
            <>
              <p className="small">
                {application.fullName} · {application.designation}
                {application.reference && (
                  <>
                    {" "}
                    · reference <code>{application.reference}</code>
                  </>
                )}
              </p>
              <div className="enroll-credentials">
                <strong>Your sign-in</strong>
                <p className="small" style={{ marginTop: "0.2rem" }}>
                  Username: <code>{application.mobile}</code> — your mobile number.
                  <br />
                  Password: the password you chose on the form.
                </p>
                <p className="tiny muted" style={{ marginTop: "0.35rem" }}>
                  The account stays disabled until the Administrative Officer approves the registration. After approval you can
                  sign in and work with the duties of your designation.
                </p>
              </div>
              <p className="tiny muted">Submitted {formatDate(application.createdAt)} · status {application.status}</p>
            </>
          ) : (
            <p className="small muted">This reference is not on record. Contact the centre office.</p>
          )}
          <div className="inline" style={{ marginTop: "1rem" }}>
            <Link href="/login" className="btn btn-primary btn-sm">
              Sign in
            </Link>
            <Link href="/" className="btn btn-outline btn-sm">
              Public board
            </Link>
          </div>
        </section>
      </main>
    );
  }

  /* -------------------------------------------------------- link checks */
  const invite = token ? await prisma.staffInvite.findUnique({ where: { token } }) : null;
  const expired = invite ? invite.expiresAt.getTime() < Date.now() : false;
  const usable = Boolean(invite && !invite.usedAt && !expired);

  if (!usable) {
    return (
      <main className="public-board">
        {header}
        <section className="card">
          <p className="inline" style={{ color: "var(--red)", fontWeight: 700, marginBottom: "0.5rem" }}>
            <ShieldCheck size={17} /> Link not usable / दुवा वापरण्यायोग्य नाही
          </p>
          <p className="small muted">
            {invite?.usedAt
              ? "This registration link has already been used. Each link works for one staff member only."
              : expired
                ? "This registration link has expired."
                : "This page needs a registration link issued by the Administrative Officer."}
          </p>
          <p className="small muted" style={{ marginTop: "0.4rem" }}>
            Ask the centre office for a fresh link. If you already registered, sign in with your mobile number.
          </p>
          <Link href="/login" className="btn btn-primary btn-sm" style={{ marginTop: "0.9rem" }}>
            Sign in
          </Link>
        </section>
      </main>
    );
  }

  const pinnedDesignation = invite?.designation ?? "";
  const pinnedDepartment = invite?.departmentId ?? "";

  return (
    <main className="public-board enroll-board">
      {header}

      <div className="enroll-intro">
        <div>
          <h2>कर्मचारी नोंदणी</h2>
          <p className="h2-en">Staff registration</p>
          <p className="small muted">
            Created for you by the Administrative Officer. Your mobile number becomes your username and you choose your own
            password. The account is enabled after the Administrative Officer approves this registration.
          </p>
        </div>
        <Link href="/login" className="btn btn-outline btn-sm">
          Sign in
        </Link>
      </div>

      <div className="alert alert-info">
        <Clock3 size={16} /> This link is valid until {formatDate(invite?.expiresAt)} and works once. Fill in your details exactly
        as they appear in your service record.
      </div>

      <ActionForm action={submitStaffRegistration} submitLabel="Submit registration / नोंदणी सादर करा">
        {/* Honeypot: invisible to people, filled only by scripts. */}
        <div className="hp-field" aria-hidden="true">
          <label htmlFor="website">Website</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>
        <input type="hidden" name="token" value={token} />

        <section className="card">
          <h3 className="enroll-section-title">
            Photograph <span className="muted">— छायाचित्र</span>
          </h3>
          <div className="enroll-photo">
            <Camera size={22} />
            <div>
              <label className="btn btn-outline btn-sm" htmlFor="photo">
                Take or upload photo / फोटो काढा किंवा अपलोड करा
              </label>
              <input
                id="photo"
                name="photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="user"
                required
                className="sr-only"
              />
              <p className="tiny muted">Required · JPEG, PNG or WebP · up to 2 MB · recent passport-style photograph.</p>
            </div>
          </div>
        </section>

        <section className="card">
          <h3 className="enroll-section-title">
            Identity <span className="muted">— ओळख</span>
          </h3>
          <div className="row-2">
            <div className="field">
              <label>
                Full name <span className="req">*</span>
              </label>
              <input name="fullName" className="input" required minLength={3} maxLength={90} placeholder="SURNAME FIRSTNAME FATHERNAME" />
            </div>
            <div className="field">
              <label>
                Mobile number (your username) <span className="req">*</span>
              </label>
              <input name="mobile" className="input" required inputMode="numeric" maxLength={10} placeholder="10 digits" />
            </div>
          </div>
          <div className="row-2">
            <div className="field">
              <label>
                Choose a password <span className="req">*</span>
              </label>
              <input name="password" type="password" className="input" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" />
            </div>
            <div className="field">
              <label>
                Confirm password <span className="req">*</span>
              </label>
              <input name="confirmPassword" type="password" className="input" required minLength={8} autoComplete="new-password" />
            </div>
          </div>
          <div className="field">
            <label>Email (optional)</label>
            <input name="email" type="email" className="input" maxLength={120} />
          </div>
        </section>

        <section className="card">
          <h3 className="enroll-section-title">
            Posting <span className="muted">— नियुक्ती</span>
          </h3>
          <div className="row-2">
            <div className="field">
              <label>
                Designation <span className="req">*</span>
              </label>
              {pinnedDesignation ? (
                <>
                  <input className="input" value={pinnedDesignation} readOnly />
                  <input type="hidden" name="designation" value={pinnedDesignation} />
                  <p className="tiny muted">Fixed on the link by the Administrative Officer.</p>
                </>
              ) : (
                <select name="designation" className="select" required defaultValue="">
                  <option value="" disabled>
                    Select your designation
                  </option>
                  {DESIGNATION_OPTIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="field">
              <label>Department</label>
              {pinnedDepartment ? (
                <>
                  <input
                    className="input"
                    value={departments.find((department) => department.id === pinnedDepartment)?.name ?? "Assigned by the office"}
                    readOnly
                  />
                  <input type="hidden" name="departmentId" value={pinnedDepartment} />
                </>
              ) : (
                <select name="departmentId" className="select" defaultValue="">
                  <option value="">Not assigned</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
          <div className="field" style={{ maxWidth: 280 }}>
            <label>Date of joining</label>
            <input name="joiningDate" type="date" className="input" />
          </div>
        </section>
      </ActionForm>

      <footer className="public-foot">
        <p className="tiny muted">
          Police Training Centre, Akola · Gadanki, Old City, Akola 444002 · Maharashtra Police. Registration attempts and
          approvals are recorded in the audit trail.
        </p>
      </footer>
    </main>
  );
}
