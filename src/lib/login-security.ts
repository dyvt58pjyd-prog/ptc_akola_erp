import { headers } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { prisma } from "./prisma";
import { sessionKey } from "./session";

/** Consecutive wrong passwords before the account is locked. */
export const MAX_FAILURES = 5;
/** How long an account stays locked. */
export const LOCK_MINUTES = 15;
/** Failed attempts on one account before a human check is required. */
export const CHALLENGE_AFTER = 3;
/** Failed attempts from one network before every sign-in from it gets a check. */
export const IP_CHALLENGE_AFTER = 10;
/** Wrong passwords from one network before every sign-in from it is refused. */
export const MAX_IP_FAILURES = 30;
/** The rolling window used for throttling. */
export const WINDOW_MINUTES = 15;

const FAILURE_OUTCOMES = ["FAILED", "LOCKED", "CHALLENGE_FAILED"];

export type Challenge = { question: string; token: string };

export async function requestContext(): Promise<{ ip: string; userAgent: string }> {
  const store = await headers();
  const forwarded = store.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || store.get("x-real-ip") || "unknown";
  const userAgent = (store.get("user-agent") ?? "unknown").slice(0, 180);
  return { ip, userAgent };
}

function windowStart(): Date {
  return new Date(Date.now() - WINDOW_MINUTES * 60_000);
}

export async function recordAttempt(input: {
  username: string;
  ip: string;
  userAgent: string;
  outcome: string;
}): Promise<void> {
  try {
    await prisma.loginAttempt.create({
      data: {
        username: input.username.slice(0, 80) || "unknown",
        ip: input.ip.slice(0, 80),
        userAgent: input.userAgent,
        outcome: input.outcome,
      },
    });
    // Housekeeping: keep only a month of attempt history.
    if (Math.random() < 0.05) {
      await prisma.loginAttempt.deleteMany({
        where: { createdAt: { lt: new Date(Date.now() - 30 * 86_400_000) } },
      });
    }
  } catch (error) {
    console.error("Login attempt write failed", error);
  }
}

export async function ipFailureCount(ip: string): Promise<number> {
  if (ip === "unknown") return 0;
  return prisma.loginAttempt.count({
    where: { ip, outcome: { in: FAILURE_OUTCOMES }, createdAt: { gte: windowStart() } },
  });
}

export async function isIpThrottled(ip: string): Promise<boolean> {
  return (await ipFailureCount(ip)) >= MAX_IP_FAILURES;
}

/** Minutes left on an active lock, or null when the account is not locked. */
export function lockMinutesLeft(user: { lockedUntil: Date | null }): number | null {
  if (!user.lockedUntil) return null;
  const remaining = user.lockedUntil.getTime() - Date.now();
  return remaining > 0 ? Math.ceil(remaining / 60_000) : null;
}

/**
 * Record one wrong password. Returns the new consecutive count and whether the
 * account has just been locked.
 */
export async function registerFailure(userId: string): Promise<{ count: number; locked: boolean }> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { failedLoginCount: { increment: 1 }, lastFailedLoginAt: new Date() },
    select: { failedLoginCount: true },
  });

  if (updated.failedLoginCount >= MAX_FAILURES) {
    await prisma.user.update({
      where: { id: userId },
      data: { lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
    });
    return { count: updated.failedLoginCount, locked: true };
  }
  return { count: updated.failedLoginCount, locked: false };
}

export async function clearFailures(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { failedLoginCount: 0, lockedUntil: null },
  });
}

/**
 * A short arithmetic challenge, signed so it cannot be replayed or answered
 * offline. Only asked once an account or network has produced repeated failures.
 */
export async function createChallenge(): Promise<Challenge> {
  const a = 2 + Math.floor(Math.random() * 8);
  const b = 2 + Math.floor(Math.random() * 8);
  const token = await new SignJWT({ answer: String(a + b), kind: "login-challenge" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(sessionKey());
  return { question: `${a} + ${b} = ?`, token };
}

export async function verifyChallenge(token: string, answer: string): Promise<boolean> {
  if (!token || !answer.trim()) return false;
  try {
    const { payload } = await jwtVerify(token, sessionKey(), { algorithms: ["HS256"] });
    return (
      payload.kind === "login-challenge" &&
      typeof payload.answer === "string" &&
      payload.answer === answer.trim()
    );
  } catch {
    return false;
  }
}
