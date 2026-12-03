"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { createSession, destroySession } from "@/lib/session";
import { audit } from "@/lib/audit";
import {
  CHALLENGE_AFTER,
  IP_CHALLENGE_AFTER,
  LOCK_MINUTES,
  MAX_FAILURES,
  WINDOW_MINUTES,
  clearFailures,
  createChallenge,
  ipFailureCount,
  isIpThrottled,
  lockMinutesLeft,
  recordAttempt,
  registerFailure,
  requestContext,
  verifyChallenge,
  type Challenge,
} from "@/lib/login-security";

export type SignInResult =
  | { success: true; redirectTo: string }
  | { error: string; requireChallenge?: boolean; challenge?: Challenge };

export async function signIn(formData: FormData): Promise<SignInResult> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const challengeToken = String(formData.get("challengeToken") ?? "");
  const challengeAnswer = String(formData.get("challengeAnswer") ?? "");
  const { ip, userAgent } = await requestContext();

  if (!username || !password) return { error: "Enter your username and password." };

  // A network that keeps failing is refused outright before any password work.
  if (await isIpThrottled(ip)) {
    await recordAttempt({ username, ip, userAgent, outcome: "THROTTLED" });
    await audit({
      actorName: username,
      action: "LOGIN_THROTTLED",
      entityType: "User",
      summary: `Sign-in refused from ${ip} (${userAgent}): too many failed attempts on this network`,
    });
    return { error: `Too many failed attempts from this network. Wait ${WINDOW_MINUTES} minutes and try again.` };
  }

  const user = await prisma.user.findUnique({
    where: { username },
    include: { roles: { include: { role: true } } },
  });

  // A single generic message avoids revealing which accounts exist.
  if (!user) {
    await recordAttempt({ username, ip, userAgent, outcome: "FAILED" });
    await audit({
      actorName: username,
      action: "LOGIN_FAILED",
      entityType: "User",
      summary: `Failed sign-in for unknown username ${username} from ${ip} (${userAgent})`,
    });
    const spamGuard = (await ipFailureCount(ip)) >= IP_CHALLENGE_AFTER;
    return spamGuard
      ? { error: "Invalid username or password.", requireChallenge: true, challenge: await createChallenge() }
      : { error: "Invalid username or password." };
  }

  // An active lock is checked before the password so guessing cannot continue.
  const lockedFor = lockMinutesLeft(user);
  if (lockedFor !== null) {
    await recordAttempt({ username, ip, userAgent, outcome: "LOCKED" });
    await audit({
      actorId: user.id,
      actorName: user.fullName,
      action: "LOGIN_LOCKED",
      entityType: "User",
      entityId: user.id,
      summary: `Sign-in refused for locked account ${username} from ${ip}; ${lockedFor} minute(s) remaining`,
    });
    return {
      error: `This account is locked after ${MAX_FAILURES} failed attempts. Try again in ${lockedFor} minute${
        lockedFor === 1 ? "" : "s"
      }, or ask the Administrative Officer to unlock it.`,
    };
  }

  // A lock that has run out is cleared the next time the account is used.
  if (user.lockedUntil) {
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null },
    });
    user.failedLoginCount = 0;
  }

  const challengeDue =
    user.failedLoginCount >= CHALLENGE_AFTER || (await ipFailureCount(ip)) >= IP_CHALLENGE_AFTER;

  if (challengeDue && !(await verifyChallenge(challengeToken, challengeAnswer))) {
    await recordAttempt({ username, ip, userAgent, outcome: "CHALLENGE_FAILED" });
    await audit({
      actorId: user.id,
      actorName: user.fullName,
      action: "LOGIN_CHALLENGE",
      entityType: "User",
      entityId: user.id,
      summary: `Security check not passed for ${username} from ${ip} (${userAgent})`,
    });
    return {
      error: "Complete the security check to continue.",
      requireChallenge: true,
      challenge: await createChallenge(),
    };
  }

  const matches = await bcrypt.compare(password, user.passwordHash);

  if (!matches) {
    const { count, locked } = await registerFailure(user.id);
    await recordAttempt({ username, ip, userAgent, outcome: "FAILED" });
    await audit({
      actorId: user.id,
      actorName: user.fullName,
      action: "LOGIN_FAILED",
      entityType: "User",
      entityId: user.id,
      summary: `Failed sign-in for ${username} from ${ip} (${userAgent}); attempt ${count} of ${MAX_FAILURES}`,
    });

    if (locked) {
      await audit({
        actorId: user.id,
        actorName: user.fullName,
        action: "LOGIN_ACCOUNT_LOCKED",
        entityType: "User",
        entityId: user.id,
        summary: `Account ${username} locked for ${LOCK_MINUTES} minutes after ${MAX_FAILURES} failed attempts from ${ip}`,
      });
      return {
        error: `Too many wrong passwords. This account is locked for ${LOCK_MINUTES} minutes; the Administrative Officer can unlock it sooner.`,
      };
    }

    const remaining = MAX_FAILURES - count;
    const base = {
      error: `Invalid username or password. ${remaining} attempt${remaining === 1 ? "" : "s"} left before the account locks.`,
    };
    return count >= CHALLENGE_AFTER
      ? { ...base, requireChallenge: true, challenge: await createChallenge() }
      : base;
  }

  if (!user.isActive) {
    await recordAttempt({ username, ip, userAgent, outcome: "BLOCKED" });
    await audit({
      actorId: user.id,
      actorName: user.fullName,
      action: "LOGIN_BLOCKED",
      entityType: "User",
      entityId: user.id,
      summary: `Sign-in blocked for deactivated account ${username} from ${ip}`,
    });
    return { error: "This account has been deactivated. Contact the Super Administrator." };
  }

  await clearFailures(user.id);
  await createSession({ userId: user.id, username: user.username });
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await recordAttempt({ username, ip, userAgent, outcome: "SUCCESS" });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    action: "LOGIN",
    entityType: "User",
    entityId: user.id,
    summary: `${user.fullName} signed in from ${ip} (${userAgent})`,
  });

  // The vendor's seat lands in its own console; a cadet lands in self-service;
  // institution accounts go to the administration dashboard.
  const developer = user.roles.some((assignment) => assignment.role.code === "DEVELOPER");
  const trainee = user.roles.some((assignment) => assignment.role.code === "TRAINEE");
  return { success: true, redirectTo: developer ? "/developer" : trainee ? "/my" : "/dashboard" };
}

export async function signOut() {
  await destroySession();
  redirect("/login");
}
