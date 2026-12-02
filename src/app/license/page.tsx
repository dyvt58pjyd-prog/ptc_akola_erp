import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, KeyRound, LogOut, MonitorSmartphone, ShieldCheck } from "lucide-react";
import { can, isDeveloper, requireUser } from "@/lib/auth";
import { signOut } from "@/app/actions/auth";
import { getLicenseStatus, licenseNotice, type LicenseState } from "@/lib/license";
import { getLocale, phrase } from "@/lib/i18n";
import { getSettings } from "@/lib/settings";
import { formatDate } from "@/lib/format";
import LicenseForm from "@/components/LicenseForm";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import RealtimeSync from "@/components/RealtimeSync";

export const dynamic = "force-dynamic";

const TONE: Record<LicenseState, string> = {
  ACTIVE: "green",
  EXPIRING: "gold",
  GRACE: "gold",
  TRIAL: "navy",
  EXPIRED: "red",
  INVALID: "red",
};

const LABEL: Record<LicenseState, { en: string; mr: string }> = {
  ACTIVE: { en: "Licence active", mr: "परवाना चालू" },
  EXPIRING: { en: "Renewal due", mr: "नूतनीकरण आवश्यक" },
  GRACE: { en: "Grace period", mr: "सवलत कालावधी" },
  TRIAL: { en: "Evaluation period", mr: "चाचणी कालावधी" },
  EXPIRED: { en: "Licence expired", mr: "परवाना कालबाह्य" },
  INVALID: { en: "Licence not valid here", mr: "परवाना या प्रणालीसाठी अवैध" },
};

export default async function LicensePage() {
  const user = await requireUser();
  const locale = await getLocale();
  const mr = locale === "mr";
  const licence = await getLicenseStatus();
  const settings = await getSettings();
  const tone = TONE[licence.state];
  const support = [settings["vendor.name"], settings["vendor.email"], settings["vendor.phone"]].filter(Boolean);
  const mayActivate = can(user, "access.user.update");
  const backHref = isDeveloper(user) ? "/developer" : "/dashboard";

  const facts: { label: string; value: React.ReactNode }[] = [
    { label: mr ? "परवानाधारक" : "Licensed to", value: licence.issuedTo ?? (mr ? "अद्याप नियुक्त नाही" : "Not yet assigned") },
    { label: mr ? "आराखडा" : "Plan", value: licence.plan ?? "—" },
    { label: mr ? "वैधता समाप्ती" : "Valid until", value: licence.expiresAt ? formatDate(licence.expiresAt) : "—" },
    {
      label: mr ? "शिल्लक दिवस" : "Days remaining",
      value: licence.usingTrial ? `${Math.max(0, licence.daysLeft)} ${mr ? "चाचणी" : "trial"}` : String(licence.daysLeft),
    },
    {
      label: mr ? "इंस्टॉलेशन आयडी" : "Installation ID",
      value: <code>{licence.installationId}</code>,
    },
  ];

  return (
    <div className="license-shell">
      <RealtimeSync />
      <header className="license-top">
        <div className="license-brand">
          <div className="brand-mark" style={{ width: 42, height: 42, overflow: "hidden" }}>
            <img
              src="/ptc-emblem.webp"
              alt=""
              width={42}
              height={42}
              style={{ width: "100%", height: "100%", maxWidth: 42, maxHeight: 42, objectFit: "contain", display: "block" }}
            />
          </div>
          <div>
            <strong>{phrase(locale, "PTC Akola ERP")}</strong>
            <span>{phrase(locale, "Training & Administration")}</span>
          </div>
        </div>
        <div className="license-actions">
          <LocaleSwitcher locale={locale} showLabel />
          <form action={signOut}>
            <button type="submit" className="btn btn-ghost btn-sm">
              <LogOut size={14} /> {phrase(locale, "Sign out")}
            </button>
          </form>
        </div>
      </header>

      <section className="license-card">
        <div className="license-head">
          <div>
            <span className={`badge badge-${tone}`}>{mr ? LABEL[licence.state].mr : LABEL[licence.state].en}</span>
            <h1 style={{ marginTop: "0.45rem" }}>{mr ? "परवाना व नूतनीकरण" : "Licence and renewal"}</h1>
          </div>
          {!licence.blocked && (
            <Link href={backHref} className="btn btn-outline btn-sm">
              <ArrowLeft size={14} /> {phrase(locale, "Back to dashboard")}
            </Link>
          )}
        </div>

        <p className={`licence-note licence-${licence.state.toLowerCase()}`}>
          <ShieldCheck size={15} /> {licenseNotice(licence, locale)}
        </p>

        <dl className="license-facts">
          {facts.map((fact) => (
            <div className="license-fact" key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          ))}
        </dl>

        <p className="tiny muted" style={{ marginTop: "0.9rem" }}>
          <MonitorSmartphone size={13} />{" "}
          {mr
            ? "हा परवाना या सर्व्हरशी जोडलेला आहे. सर्व्हर बदलल्यास नवीन आयडी विक्रेत्याला कळवा."
            : "This licence is bound to this server. If the server changes, send the new installation ID to the vendor."}
        </p>
      </section>

      <section className="license-card">
        <h2 style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.6rem" }}>
          <KeyRound size={16} /> {mr ? "नूतनीकरण की भरा" : "Enter a renewal key"}
        </h2>

        {mayActivate ? (
          <>
            <LicenseForm
              label={mr ? "परवाना की" : "Licence key"}
              placeholder="PTC-LIC1.…"
              submitLabel={mr ? "परवाना सक्रिय करा" : "Activate licence"}
              pendingLabel={mr ? "तपासत आहे…" : "Checking…"}
              help={
                mr
                  ? "विक्रेत्याकडून मिळालेली नवीन की येथे चिकटवा. जुना कालावधी बदलून नवीन मुदत लागू होईल."
                  : "Paste the new key from the vendor. It replaces the current term and extends the expiry."
              }
            />

            <ol className="license-steps">
              <li>{mr ? "वरील इंस्टॉलेशन आयडी विक्रेत्याला पाठवा." : "Send the installation ID above to the vendor."}</li>
              <li>{mr ? "विक्रेता एका वर्षासाठी नवीन की तयार करेल." : "The vendor issues a key for the required term (one year by default)."}</li>
              <li>{mr ? "ती की येथे चिकटवून सक्रिय करा — पुन्हा सुरू करण्याची गरज नाही." : "Paste it here and activate — no restart is needed."}</li>
            </ol>
          </>
        ) : (
          <p className="muted small">
            {mr
              ? "केवळ प्रशासकीय अधिकारी परवाना सक्रिय करू शकतात. इंस्टॉलेशन आयडी त्यांना कळवा."
              : "Only the Administrative Officer can activate a licence. Send them the installation ID above."}
          </p>
        )}
      </section>

      {support.length > 0 && (
        <p className="tiny muted" style={{ textAlign: "center" }}>
          {mr ? "नूतनीकरणासाठी संपर्क" : "Renewals & support"}: {support.join(" · ")}
        </p>
      )}

      <p className="tiny muted" style={{ textAlign: "center" }}>
        {mr
          ? "परवाना स्थानिक पातळीवर सत्यापित होतो — इंटरनेटशिवायही प्रणाली चालते."
          : "Licences are verified offline on this server — the system works without an internet connection."}
      </p>
    </div>
  );
}
