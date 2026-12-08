"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Layers,
  BadgeCheck,
  CalendarCheck,
  CalendarOff,
  BedDouble,
  Boxes,
  ShieldCheck,
  ScrollText,
  Award,
  Activity,
  Stethoscope,
  Gavel,
  BookOpen,
  Wallet,
  Car,
  UtensilsCrossed,
  Megaphone,
  ClipboardCheck,
  MessageSquareText,
  Ticket,
  UserPlus,
  KeyRound,
  Settings,
  ShieldCheck as ShieldKey,
  Terminal,
  ChartColumn,
  Search,
  Upload,
  Fingerprint,
} from "lucide-react";

const ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  dashboard: LayoutDashboard,
  trainees: Users,
  batches: Layers,
  staff: BadgeCheck,
  attendance: CalendarCheck,
  leave: CalendarOff,
  hostel: BedDouble,
  stores: Boxes,
  access: ShieldCheck,
  audit: ScrollText,
  exams: Award,
  fitness: Activity,
  medical: Stethoscope,
  discipline: Gavel,
  documents: BookOpen,
  finance: Wallet,
  vehicles: Car,
  mess: UtensilsCrossed,
  notices: Megaphone,
  enrollments: ClipboardCheck,
  alerts: MessageSquareText,
  outpass: Ticket,
  registration: UserPlus,
  keys: KeyRound,
  settings: Settings,
  shield: ShieldKey,
  developer: Terminal,
  report: ChartColumn,
  search: Search,
  upload: Upload,
  security: Fingerprint,
};

export type NavItem = {
  href: string;
  /** Label in the selected language. */
  label: string;
  /** The same option in the other language, shown underneath. */
  sublabel?: string;
  group: string;
  groupSub?: string;
  icon: keyof typeof ICONS;
};

export default function PortalNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  // The deepest matching path wins, so /staff/registrations does not also light
  // up /staff, and /leave/staff does not also light up /leave.
  const activeHref = items
    .map((item) => item.href)
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];

  const groups = items.reduce<Record<string, NavItem[]>>((accumulator, item) => {
    (accumulator[item.group] ??= []).push(item);
    return accumulator;
  }, {});

  return (
    <nav className="nav" aria-label="Main">
      {Object.entries(groups).map(([group, links]) => (
        <div key={group} className="nav-section">
          <div className="nav-group">
            {group}
            {links[0].groupSub && <span className="nav-group-sub">{links[0].groupSub}</span>}
          </div>
          {links.map((link) => {
            const Icon = ICONS[link.icon] ?? LayoutDashboard;
            const active = link.href === activeHref;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`nav-link ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={17} />
                <span className="nav-text">
                  <span className="nav-label">{link.label}</span>
                  {link.sublabel && <span className="nav-sub">{link.sublabel}</span>}
                </span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
