import { redirect } from "next/navigation";
import { BadgeCheck, Fingerprint, LockKeyhole, ScrollText, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import LoginForm from "@/components/LoginForm";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import LoginClock from "@/components/LoginClock";
import LoginScene from "@/components/LoginScene";
import StarField from "@/components/StarField";
import { getCurrentUser, isDeveloper, PERMISSIONS, ROLES } from "@/lib/auth";
import { getLocale, phrase } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reset?: string }>;
}) {
  const { reset } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(isDeveloper(user) ? "/developer" : "/dashboard");

  const locale = await getLocale();
  const settings = await getSettings();
  const mr = locale === "mr";

  return (
    <LoginScene>
      <div className="mh-flag-line" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      <section className="login-brand">
        <div className="login-top">
          <div className="emblem-stage">
            {/* Three orbits in the flag's colours, turning in three planes. */}
            <div className="emblem-rings" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            {/* A wireframe cube turning behind the crest: six gold edges. */}
            <div className="emblem-cube" aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="emblem-glow" aria-hidden="true" />
            <div
              className="login-emblem"
              style={{ width: 112, height: 112, overflow: "hidden", background: "#fff" }}
            >
              <img
                src="/emblem.webp"
                alt="Maharashtra Police Training Directorate emblem"
                width={112}
                height={112}
                style={{ width: "100%", height: "100%", maxWidth: 112, maxHeight: 112, objectFit: "contain", display: "block" }}
              />
            </div>
          </div>
          <LocaleSwitcher locale={locale} />
        </div>

        <div className="login-state">
          <span className="mh-kicker">महाराष्ट्र पोलीस</span>
          <span className="mh-divider" aria-hidden="true" />
          <span>Maharashtra Police</span>
        </div>
        <p className="mh-directorate">Training Directorate · Home Department</p>

        <h1>पोलीस प्रशिक्षण केंद्र, अकोला</h1>
        <h2>Police Training Centre, Akola</h2>

        <p className="login-motto">“सद्रक्षणाय खलनिग्रहणाय”</p>
        <LoginClock />
        <p className="login-lede">
          {phrase(
            locale,
            "Centralised training and administration ERP. Every department, register, approval and report in one place — governed by role, recorded in the audit trail."
          )}
        </p>

        <div className="login-badges">
          <span>
            <ShieldCheck size={13} /> {PERMISSIONS.length} capabilities
          </span>
          <span>
            <Users size={13} /> {ROLES.length} roles
          </span>
          <span>
            <ScrollText size={13} /> {mr ? "संपूर्ण लेखाजोखा" : "Fully audited"}
          </span>
        </div>

        <div className="login-points">
          <div>
            <Fingerprint size={15} /> {phrase(locale, "Server-side authorisation on every action")}
          </div>
          <div>
            <ScrollText size={15} /> {phrase(locale, "Append-only audit of every change")}
          </div>
        </div>

        <div className="login-brand-foot">
          <span>Government of Maharashtra</span>
          <span>Police Training Centre, Akola</span>
        </div>
      </section>

      <section className="login-form-side">
        {/* Depth behind the card: a grid floor, two lights and two panels. */}
        <div className="login-depth" aria-hidden="true">
          <span className="depth-grid" />
          <span className="depth-orb depth-orb-a" />
          <span className="depth-orb depth-orb-b" />
          <span className="depth-panel depth-panel-a" />
          <span className="depth-panel depth-panel-b" />
        </div>
        <StarField />
        <div className="login-card">
          <div className="login-card-head">
            <span className="login-secure">
              <LockKeyhole size={12} /> {mr ? "सुरक्षित प्रवेश" : "Secure access"}
            </span>
            <h2>{phrase(locale, "Sign in")}</h2>
            <p>{phrase(locale, "Authorised personnel only. Activity on this portal is recorded.")}</p>
          </div>

          <LoginForm
            usernameLabel={phrase(locale, "Username")!}
            usernamePlaceholder={phrase(locale, "e.g. principal or admission number")!}
            passwordLabel={phrase(locale, "Password")!}
            signInLabel={phrase(locale, "Sign in")!}
            signingInLabel={phrase(locale, "Signing in…")!}
            challengeLabel={phrase(locale, "Security check")!}
            answerLabel={phrase(locale, "Answer")!}
            showPasswordLabel={mr ? "पासवर्ड दाखवा" : "Show password"}
            hidePasswordLabel={mr ? "पासवर्ड लपवा" : "Hide password"}
            capsLockLabel={mr ? "Caps Lock चालू आहे." : "Caps Lock is on."}
            rememberMeLabel={mr ? "३० दिवस लक्षात ठेवा" : "Remember me for 30 days"}
            totpLabel={mr ? "प्रमाणक कोड" : "Authenticator code"}
            totpHint={
              mr
                ? "तुमच्या प्रमाणक ॲपमधील ६ अंकी कोड टाका."
                : "Enter the 6-digit code from your authenticator app."
            }
            forgotLabel={mr ? "पासवर्ड विसरलात?" : "Forgot password?"}
          />

          {reset && (
            <div className="alert alert-success" style={{ marginTop: "0.7rem" }}>
              Password changed. Sign in with the new password.
            </div>
          )}

          <div className="login-help">
            <BadgeCheck size={14} />
            <span>
              {mr ? "प्रवेशात अडचण असल्यास प्रशासकीय अधिकाऱ्याशी संपर्क साधा." : "Trouble signing in? Contact the Administrative Officer."}
              {settings["institution.email"] && (
                <>
                  {" "}
                  <a href={`mailto:${settings["institution.email"]}`}>{settings["institution.email"]}</a>
                </>
              )}
            </span>
          </div>

          <div className="enroll-cta">
            <strong>{phrase(locale, "New cadet? The enrolment form is here.")}</strong>
            <p className="tiny muted">
              {phrase(
                locale,
                "Fill the public enrolment form to apply. Your batch-chest username and mobile-number password are generated the moment you submit it."
              )}
            </p>
            <Link href="/enroll" className="btn btn-primary btn-sm btn-block">
              {phrase(locale, "Open enrolment form / नोंदणी फॉर्म")}
            </Link>
          </div>

          {/* Demo credentials are a development aid only; a production build never shows them. */}
          {process.env.NODE_ENV !== "production" && (
            <details className="demo-box">
              <summary>{phrase(locale, "Demo accounts — one per role")}</summary>
              <div className="demo-grid">
                <div className="demo-row">
                  <strong>Principal</strong>
                  <span>
                    <code>principal</code> / <code>Principal@2026</code>
                  </span>
                </div>
                <div className="demo-row">
                  <strong>Vice Principal</strong>
                  <span>
                    <code>viceprincipal</code> / <code>VicePrincipal@2026</code>
                  </span>
                </div>
                <div className="demo-row">
                  <strong>Administrative Officer</strong>
                  <span>
                    <code>admin</code> / <code>Admin@2026</code>
                  </span>
                </div>
                <div className="demo-row">
                  <strong>Instructor</strong>
                  <span>
                    <code>trainer</code> / <code>Trainer@2026</code>
                  </span>
                </div>
                <div className="demo-row">
                  <strong>Hostel Warden</strong>
                  <span>
                    <code>warden</code> / <code>Warden@2026</code>
                  </span>
                </div>
                <div className="demo-row">
                  <strong>Medical Officer</strong>
                  <span>
                    <code>medical</code> / <code>Medical@2026</code>
                  </span>
                </div>
                <div className="demo-row">
                  <strong>Office Clerk</strong>
                  <span>
                    <code>clerk</code> / <code>Clerk@2026</code>
                  </span>
                </div>
                <div className="demo-row">
                  <strong>Quartermaster</strong>
                  <span>
                    <code>store</code> / <code>Store@2026</code>
                  </span>
                </div>
                <div className="demo-row">
                  <strong>Auditor</strong>
                  <span>
                    <code>auditor</code> / <code>Auditor@2026</code>
                  </span>
                </div>
                <div className="demo-row">
                  <strong>Cadet (batch 70, chest 1)</strong>
                  <span>
                    <code>70-1</code> / <code>9822000001</code>
                  </span>
                </div>
              </div>
            </details>
          )}
        </div>

        <p className="login-foot">
          {mr ? "© 2026 पोलीस प्रशिक्षण केंद्र, अकोला" : "© 2026 Police Training Centre, Akola"} · Maharashtra Police
        </p>
      </section>
    </LoginScene>
  );
}
