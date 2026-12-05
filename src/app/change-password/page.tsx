import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getLocale, phrase } from "@/lib/i18n";
import ChangePasswordForm from "@/components/ChangePasswordForm";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  await requireUser();
  const locale = await getLocale();
  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "2rem" }}>
      <div style={{ width: "100%", maxWidth: 480 }}>
        <h1 style={{ marginBottom: "0.4rem" }}>{phrase(locale, "Change password")}</h1>
        <p className="muted small" style={{ marginBottom: "1rem" }}>
          {phrase(locale, "Your account is using a temporary password issued by an administrator.")}
        </p>
        <ChangePasswordForm />
      </div>
    </div>
  );
}