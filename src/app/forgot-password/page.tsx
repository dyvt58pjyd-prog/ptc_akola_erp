import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import ResetPasswordForm from "@/components/ResetPasswordForm";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getLocale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reset password · Police Training Centre, Akola",
  description: "Self-service password reset for PTC Akola ERP accounts.",
};

export default async function ForgotPasswordPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  const locale = await getLocale();

  return (
    <main className="public-board" style={{ maxWidth: 520, margin: "0 auto", padding: "2rem 1.1rem" }}>
      <header className="public-head" style={{ textAlign: "left" }}>
        <div className="public-head-top">
          <span className="kicker">Maharashtra Police · Training Directorate</span>
          <LocaleSwitcher locale={locale} />
        </div>
        <h1 style={{ fontSize: "1.5rem" }}>Reset your password</h1>
        <p className="muted small">पोलीस प्रशिक्षण केंद्र, अकोला · PTC Akola ERP</p>
      </header>

      <section className="card" style={{ marginTop: "1rem" }}>
        <div className="alert alert-info">
          <ShieldCheck size={15} /> A one-time code is sent to the mobile number already registered on
          your record. Nobody can reset a password by email alone.
        </div>
        <ResetPasswordForm />
      </section>

      <p style={{ marginTop: "1rem" }}>
        <Link href="/login" className="btn btn-outline btn-sm">
          <ArrowLeft size={13} /> Back to sign in
        </Link>
      </p>
    </main>
  );
}
