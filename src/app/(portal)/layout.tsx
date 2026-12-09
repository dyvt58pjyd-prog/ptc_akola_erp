import { Bell, LogOut, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser, canAny, isDeveloper, isTraineeAccount } from "@/lib/auth";
import { signOut } from "@/app/actions/auth";
import { getLicenseStatus, licenseNotice } from "@/lib/license";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import PortalNav, { type NavItem } from "@/components/PortalNav";
import MobileNav, { NavClose } from "@/components/MobileNav";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import RealtimeSync from "@/components/RealtimeSync";
import MotionLayer from "@/components/MotionLayer";
import { bilingual, getLocale, phrase } from "@/lib/i18n";

export const dynamic = "force-dynamic";

// Cadets and staff are two separate worlds in this ERP: their records, leave and
// disciplinary files never share a register or a navigation group.
const NAV: (NavItem & { permissions: string[] })[] = [
  { href: "/dashboard", label: "Command", group: "Overview", icon: "dashboard", permissions: [] },
  { href: "/reports", label: "Reports", group: "Overview", icon: "report", permissions: [] },
  { href: "/search", label: "Search", group: "Overview", icon: "search", permissions: [] },

  { href: "/trainees", label: "Cadet records", group: "Cadets", icon: "trainees", permissions: ["trainee.read"] },
  { href: "/enrollments", label: "Enrolments", group: "Cadets", icon: "enrollments", permissions: ["trainee.create"] },
  { href: "/import", label: "Import data", group: "Cadets", icon: "upload", permissions: ["trainee.create", "stores.manage", "finance.manage"] },
  { href: "/batches", label: "Batches & squads", group: "Cadets", icon: "batches", permissions: ["batch.read"] },
  { href: "/attendance", label: "Cadet attendance", group: "Cadets", icon: "attendance", permissions: ["attendance.read"] },
  { href: "/leave", label: "Cadet leave", group: "Cadets", icon: "leave", permissions: ["leave.read"] },
  { href: "/outpasses", label: "Gate passes", group: "Cadets", icon: "outpass", permissions: ["outpass.read"] },
  { href: "/exams", label: "Examinations", group: "Cadets", icon: "exams", permissions: ["exam.read"] },
  { href: "/fitness", label: "Fitness", group: "Cadets", icon: "fitness", permissions: ["fitness.read"] },
  { href: "/hostel", label: "Hostel", group: "Cadets", icon: "hostel", permissions: ["hostel.read"] },
  { href: "/mess", label: "Mess", group: "Cadets", icon: "mess", permissions: ["mess.read"] },
  { href: "/medical", label: "Medical", group: "Cadets", icon: "medical", permissions: ["medical.read"] },
  { href: "/discipline", label: "Cadet discipline", group: "Cadets", icon: "discipline", permissions: ["discipline.read"] },

  { href: "/staff", label: "Staff records", group: "Staff", icon: "staff", permissions: ["staff.read"] },
  { href: "/staff/registrations", label: "Staff registration", group: "Staff", icon: "registration", permissions: ["staff.create"] },
  { href: "/leave/staff", label: "Staff leave", group: "Staff", icon: "leave", permissions: ["leave.read"] },
  { href: "/discipline/staff", label: "Staff discipline", group: "Staff", icon: "discipline", permissions: ["discipline.read"] },

  { href: "/stores", label: "Stores", group: "Establishment", icon: "stores", permissions: ["stores.read"] },
  { href: "/vehicles", label: "Vehicles", group: "Establishment", icon: "vehicles", permissions: ["vehicle.read"] },
  { href: "/finance", label: "Finance", group: "Establishment", icon: "finance", permissions: ["finance.read"] },
  { href: "/documents", label: "Registers", group: "Establishment", icon: "documents", permissions: ["document.read"] },

  { href: "/notices", label: "Announcements", group: "Communication", icon: "notices", permissions: ["notice.read"] },
  { href: "/alerts", label: "SMS alerts", group: "Communication", icon: "alerts", permissions: ["sms.send"] },

  { href: "/access", label: "Access control", group: "System", icon: "access", permissions: ["access.user.read"] },
  { href: "/license", label: "Licence & renewal", group: "System", icon: "access", permissions: ["access.user.read"] },
  { href: "/audit", label: "Audit trail", group: "System", icon: "audit", permissions: ["audit.read"] },
  { href: "/security", label: "Security", group: "System", icon: "security", permissions: [] },
];

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // A temporary password issued by an administrator must be replaced before
  // the account is used anywhere else in the portal.
  if (user.mustChangePassword) redirect("/change-password");
  // The vendor's developer seat is a separate console, not an administration
  // login: it never lands in the police portal or its registers.
  if (isDeveloper(user)) redirect("/developer");
  // A recruit's account has a self-service portal of its own; it never sees the
  // administration registers, even in an empty state.
  if (isTraineeAccount(user)) redirect("/my");

  // An expired or foreign licence closes the administration portal; the licence
  // screen stays reachable so the Administrative Officer can renew it.
  const licence = await getLicenseStatus();
  if (licence.blocked) redirect("/license");

  // Pending work the signed-in account is expected to decide. One parallel
  // batch, each count gated by the capability that owns that queue.
  const [pendingLeaves, pendingEnrolments, pendingExpenses] = await Promise.all([
    canAny(user, ["leave.approve"])
      ? prisma.leaveApplication.count({ where: { status: "PENDING" } }).catch(() => 0)
      : 0,
    canAny(user, ["trainee.create"])
      ? prisma.enrollment.count({ where: { status: "PENDING" } }).catch(() => 0)
      : 0,
    canAny(user, ["finance.approve"])
      ? prisma.expense.count({ where: { status: "PENDING" } }).catch(() => 0)
      : 0,
  ]);
  const pendingTotal = pendingLeaves + pendingEnrolments + pendingExpenses;

  const locale = await getLocale();
  const settings = await getSettings();
  const institution = locale === "mr" ? settings["institution.name.mr"] : settings["institution.name.en"];
  const address = locale === "mr" ? settings["institution.address.mr"] : settings["institution.address.en"];

  const items: NavItem[] = NAV.filter(
    (item) => item.permissions.length === 0 || canAny(user, item.permissions)
  ).map(({ href, label, group, icon }) => {
    const item = bilingual(locale, label);
    const section = bilingual(locale, group);
    return {
      href,
      label: item.primary,
      sublabel: item.secondary,
      group: section.primary,
      groupSub: section.secondary,
      icon,
    };
  });

  const roleNames = user.roles.map((role) => phrase(locale, role.name)).join(", ") || phrase(locale, "No role");
  const today = new Intl.DateTimeFormat(locale === "mr" ? "mr-IN" : "en-GB", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="shell">
      <RealtimeSync />
      <MotionLayer />
      <MobileNav
        title="PTC Akola ERP"
        subtitle={phrase(locale, "Training & Administration")}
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
            <span>{phrase(locale, "Training & Administration")}</span>
          </div>
          <NavClose label={phrase(locale, "Close menu")} />
        </div>

        <PortalNav items={items} />

        <div className="sidebar-foot">
          <LocaleSwitcher locale={locale} showLabel />
          <div className="sidebar-user">
            <strong>{user.fullName}</strong>
            <span>{roleNames}</span>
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
            <span>{today}</span>
            {pendingTotal > 0 && (
              <Link href="/dashboard" className="badge badge-gold" title="Items waiting for your decision">
                <Bell size={12} /> {pendingTotal} pending
              </Link>
            )}
            {user.roles.slice(0, 2).map((role) => (
              <span key={role.code} className="badge badge-navy">
                {phrase(locale, role.name)}
              </span>
            ))}
          </div>
        </div>

        {licence.state !== "ACTIVE" && (
          <div className={`licence-strip licence-${licence.state.toLowerCase()}`}>
            <ShieldAlert size={15} />
            <span>{licenseNotice(licence, locale)}</span>
            <Link href="/license">{phrase(locale, "Renew licence")}</Link>
          </div>
        )}

        {children}
      </main>
    </div>
  );
}
