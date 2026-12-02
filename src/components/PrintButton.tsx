"use client";

import { Printer } from "lucide-react";

export default function PrintButton({
  label = "Print",
  variant = "primary",
}: {
  label?: string;
  variant?: "primary" | "outline";
}) {
  return (
    <button type="button" className={`btn btn-${variant}`} onClick={() => window.print()}>
      <Printer size={14} /> {label}
    </button>
  );
}
