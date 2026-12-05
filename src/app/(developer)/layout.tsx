import { LogOut, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser, isDeveloper } from "@/lib/auth";
import { signOut } from "@/app/actions/auth";
import { getLicenseStatus, licenseNotice } from "@/lib/license";
import { getSettings } from "@/lib/settings";
import PortalNav, { type NavItem } from "@/components/PortalNav";
import MobileNav, { NavClose } from "@/components/MobileNav";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import RealtimeSync from "@/components/RealtimeSync";
import { bilingual, getLocale, phrase } from "@/lib/i18n";

export const dynamic = "force-dynamic";

// The developer console links to itself only. Linking into the ERP registers
// would blur the vendor seat with the institution's own command structure.
const NAV = [
  { href: "/developer", label: "Console overview", group: "Developer console", icon: "dashboard" as const },
  { href: "/developer/license", label: "Licence issuing", group: "Developer console", icon: "keys" as const },
  { href: "/developer/settings", label: "Application settings", group: "Developer console", icon: "settings" as const },
];

export default async function DeveloperLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.mustChangePassword) redirect("/change-password");
  // The console is the vendor's alone; everyone else goes back to the ERP.
  if (!isDeveloper(user)) redirect("/dashboard");

  const locale = await getLocale();
  const settings = await getSettings();
  const licence = await getLicenseStatus();

  const institution = locale === "mr" ? settings["institution.name.mr"] : settings["institution.name.en"];
  const address = locale === "mr" ? settings["institution.address.mr"] : settings["institution.address.en"];

  const items: NavItem[] = NAV.map((item) => {
    const entry = bilingual(locale, item.label);
    const section = bilingual(locale, item.group);
    return {
      href: item.href,
      label: entry.primary,
      sublabel: entry.secondary,
      group: section.primary,
      groupSub: section.secondary,
      icon: item.icon,
    };
  });

  return (
    <div className="shell">
      <RealtimeSync />
      <MobileNav
        title="PTC Akola ERP"
        subtitle={phrase(locale, "Developer console")}
        menuLabel={phrase(locale, "Open menu")}
        closeLabel={phrase(locale, "Close menu")}
        actions={<LocaleSwitcher locale={locale} />}
      />

      <aside className="sidebar" id="app-nav" aria-label="PTC Akola ERP">
        <div className="brand">
          <div className="brand-mark" style={{ width: 42, height: 42, overflow: "hidden" }}>
            <img
              src="/emblem.webp"
              alt=""
              width={42}
              height={42}
              style={{ width: "100%", height: "100%", maxWidth: 42, maxHeight: 42, objectFit: "contain", display: "block" }}
            />
          </div>
          <div className="brand-text">
            <strong>{phrase(locale, "PTC Akola ERP")}</strong>
            <span>{phrase(locale, "Developer console")}</span>
          </div>
          <NavClose label={phrase(locale, "Close menu")} />
        </div>

        <PortalNav items={items} />

        <div className="sidebar-foot">
          <LocaleSwitcher locale={locale} showLabel />
          <div className="sidebar-user">
            <strong>{user.fullName}</strong>
            <span>{user.roles.map((role) => phrase(locale, role.name)).join(", ") || phrase(locale, "No role")}</span>
          </div>
          <form action={signOut}>
            <button type="submit" className="btn btn-ghost btn-sm btn-block">
              <LogOut size={14} /> {phrase(locale, "Sign out")}
            </button>
          </form>
        </div>
      </aside>

      <main className="main" id="main-content">
        <div className="topbar">
          <div className="topbar-title">
            <div>
              <strong>{institution}</strong>
              <span>{address}</span>
            </div>
          </div>
          <div className="topbar-meta">
            <span className="badge badge-gold">{phrase(locale, "Developer console")}</span>
          </div>
        </div>

        {licence.state !== "ACTIVE" && (
          <div className={`licence-strip licence-${licence.state.toLowerCase()}`}>
            <ShieldAlert size={15} />
            <span>{licenseNotice(licence, locale)}</span>
            <Link href="/developer/license">{phrase(locale, "Licence issuing")}</Link>
          </div>
        )}

        {children}
      </main>
    </div>
  );
}
