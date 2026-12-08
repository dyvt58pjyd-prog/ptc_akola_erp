/**
 * Protection for the two unauthenticated forms: `/enroll` and `/staff/register`.
 *
 * Both create rows in the database (and an account), so they are the only place
 * where a stranger can write without a session. Two cheap defences live here:
 *
 *  - a honeypot field that no human sees and no browser autofills, and
 *  - a per-network submission throttle, counted in the same `LoginAttempt`
 *    table the sign-in screen already uses, so no extra table is needed.
 */

import { prisma } from "./prisma";

/** Kinds are stored in `LoginAttempt.outcome`, prefixed so they never look like logins. */
export type PublicFormKind = "ENROLL" | "STAFF_REG";

const LIMIT = 6;
const WINDOW_MINUTES = 60;
const HONEYPOT = "website";

/**
 * A filled honeypot means a script, not a person. Callers answer exactly as they
 * would for a real submission so the bot learns nothing from the response.
 */
export function isHoneypotTripped(formData: FormData): boolean {
  return String(formData.get(HONEYPOT) ?? "").trim().length > 0;
}

export async function publicFormAllowed(kind: PublicFormKind, ip: string): Promise<boolean> {
  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000);
  const count = await prisma.loginAttempt.count({
    where: { username: "public-form", outcome: kind, ip, createdAt: { gte: since } },
  });
  return count < LIMIT;
}

export async function recordPublicSubmission(kind: PublicFormKind, ip: string, userAgent: string | null) {
  try {
    await prisma.loginAttempt.create({
      data: { username: "public-form", ip, userAgent, outcome: kind },
    });
  } catch {
    // Throttling is best-effort; a logging failure must not block a real applicant.
  }
}

export const PUBLIC_FORM_BOT_MESSAGE =
  "This form is protected against automated submissions. Try again later, or contact the centre office.";
