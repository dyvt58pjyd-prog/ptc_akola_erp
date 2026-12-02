"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Award, CalendarCheck, CalendarOff, LayoutDashboard, Ticket } from "lucide-react";

export type SelfNavItem = { href: string; label: string; sublabel?: string };

const ICONS = [LayoutDashboard, CalendarCheck, CalendarOff, Ticket, Award];

export default function SelfNav({ items }: { items: SelfNavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="self-nav" aria-label="Trainee portal">
      {items.map((item, index) => {
        const Icon = ICONS[index] ?? LayoutDashboard;
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`self-link ${active ? "active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={15} />
            <span className="nav-text">
              <span className="nav-label">{item.label}</span>
              {item.sublabel && <span className="nav-sub">{item.sublabel}</span>}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
