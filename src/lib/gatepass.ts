import { prisma } from "@/lib/prisma";
import type { Locale } from "@/lib/i18n";

export type GatePassState = "ACTIVE" | "EXPIRED" | "REVOKED";

/** A pass expires by itself at its return time — no scheduled job is needed. */
export function gatePassState(
  pass: { status: string; toAt: Date },
  now: Date = new Date()
): GatePassState {
  if (pass.status === "REVOKED") return "REVOKED";
  return pass.toAt.getTime() <= now.getTime() ? "EXPIRED" : "ACTIVE";
}

export const GATE_PASS_STATE: Record<GatePassState, { label: string; badge: string }> = {
  ACTIVE: { label: "Active", badge: "badge-green" },
  EXPIRED: { label: "Expired", badge: "badge-red" },
  REVOKED: { label: "Revoked", badge: "badge-grey" },
};

export const GATE_PASS_STATE_MR: Record<GatePassState, string> = {
  ACTIVE: "वैध",
  EXPIRED: "कालबाह्य",
  REVOKED: "रद्द",
};

export function gatePassStateLabel(locale: Locale, state: GatePassState): string {
  return locale === "mr" ? GATE_PASS_STATE_MR[state] : GATE_PASS_STATE[state].label;
}

/** `GP/2026/0007` — sequential within the calendar year. */
export async function nextGatePassNumber(now: Date = new Date()): Promise<string> {
  const year = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric" })
    .format(now)
    .slice(-4);
  const prefix = `GP/${year}/`;
  const count = await prisma.gatePass.count({ where: { passNo: { startsWith: prefix } } });
  return `${prefix}${String(count + 1).padStart(4, "0")}`;
}

/** The window a pass covers, in the centre's time, for lists and print sheets. */
export function gatePassWindow(fromAt: Date, toAt: Date): string {
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const sameDay = day.format(fromAt) === day.format(toAt);
  return sameDay
    ? `${day.format(fromAt)}, ${time.format(fromAt)} – ${time.format(toAt)}`
    : `${day.format(fromAt)}, ${time.format(fromAt)} – ${day.format(toAt)}, ${time.format(toAt)}`;
}
