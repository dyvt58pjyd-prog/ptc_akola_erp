import Link from "next/link";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { requireTrainee } from "@/lib/auth";
import { signOut } from "@/app/actions/auth";
import SelfNav, { type SelfNavItem } from "@/components/SelfNav";
import LocaleSwitcher from "@/components/LocaleSwitcher";
import RealtimeSync from "@/components/RealtimeSync";
import { getLocale, phrase } from "@/lib/i18n";

export const dynamic = "force-dynamic";

/**
 * The cadet's self-service shell: its own masthead, its own five screens and a
 * centred body. It deliberately carries none of the administration navigation —
 * a recruit never sees a staff register, an approval queue or a licence screen.
 */
export default async function TraineeLayout({ children }: { children: React.ReactNode }) {
  const { user, trainee } = await requireTrainee();
  if (user.mustChangePassword) redirect("/change-password");
  const locale = await getLocale();

  const items: SelfNavItem[] = [
    { href: "/my", label: phrase(locale, "My record") },
    { href: "/my/attendance", label: phrase(locale, "Attendance") },
    { href: "/my/leave", label: phrase(locale, "Leave") },
    { href: "/my/outpasses", label: phrase(locale, "Gate passes") },
    { href: "/my/results", label: phrase(locale, "Results") },
  ];

  return (
    <div className="self-shell">
      <RealtimeSync />

      <header className="self-bar">
        <Link href="/my" className="self-brand">
          <img
            src="/emblem.webp"
            alt=""
            width={38}
            height={38}
            style={{ width: 38, height: 38, objectFit: "contain", flexShrink: 0 }}
          />
          <span>
            <strong>{phrase(locale, "PTC Akola ERP")}</strong>
            <span>{phrase(locale, "Trainee self-service")}</span>
          </span>
        </Link>

        <div className="self-id">
          <LocaleSwitcher locale={locale} />
          <strong>{trainee.fullName}</strong>
          <span>
            {phrase(locale, "Chest")} {trainee.chestNo}
          </span>
          <form action={signOut}>
            <button type="submit" className="btn btn-outline btn-sm self-signout">
              <LogOut size={13} /> {phrase(locale, "Sign out")}
            </button>
          </form>
        </div>
      </header>

      <SelfNav items={items} />

      <main className="self-body">{children}</main>
    </div>
  );
}
