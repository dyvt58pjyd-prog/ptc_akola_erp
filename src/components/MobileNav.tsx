"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

/** Close control shown inside the drawer while it is open on a small screen. */
export function NavClose({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="sidebar-close"
      aria-label={label}
      onClick={() => window.dispatchEvent(new Event("ptc:close-nav"))}
    >
      <X size={18} />
    </button>
  );
}

/**
 * Mobile and tablet header. The sidebar becomes an off-canvas drawer so every option
 * (Command, Enrolments, all registers) stays in one predictable list instead of a
 * horizontally scrolling strip.
 */
export default function MobileNav({
  title,
  subtitle,
  actions,
  menuLabel,
  closeLabel,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  menuLabel: string;
  closeLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Navigating always closes the drawer, even when the same route is re-rendered.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.classList.toggle("nav-open", open);
    return () => document.body.classList.remove("nav-open");
  }, [open]);

  useEffect(() => {
    const close = () => setOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("ptc:close-nav", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("ptc:close-nav", close);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <>
      <header className="mobile-bar">
        <button
          type="button"
          className="mobile-menu"
          aria-label={open ? closeLabel : menuLabel}
          aria-expanded={open}
          aria-controls="app-nav"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <div className="mobile-brand">
          <strong>{title}</strong>
          <span>{subtitle}</span>
        </div>
        {actions && <div className="mobile-actions">{actions}</div>}
      </header>
      <button
        type="button"
        className={open ? "nav-scrim open" : "nav-scrim"}
        aria-label={closeLabel}
        tabIndex={open ? 0 : -1}
        onClick={() => setOpen(false)}
      />
    </>
  );
}
