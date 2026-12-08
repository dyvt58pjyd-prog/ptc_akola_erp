"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import {
  createPendingFactor,
  createSession,
  destroySession,
  readPendingFactor,
} from "@/lib/session";
import { audit } from "@/lib/audit";
import { sendSms } from "@/lib/sms";
import { verifyTotp } from "@/lib/totp";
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
  | { error: string; requireChallenge?: boolean; challenge?: Challenge }
  | { requiresTotp: true; ticket: string };

/** Where an account lands once its password (and second factor) is accepted. */
function landingPage(user: {
  mustChangePassword: boolean;
  roles: { role: { code: string } }[];
}): string {
  if (user.mustChangePassword) return "/change-password";
  const developer = user.roles.some((assignment) => assignment.role.code === "DEVELOPER");
  const trainee = user.roles.some((assignment) => assignment.role.code === "TRAINEE");
  return developer ? "/developer" : trainee ? "/my" : "/dashboard";
}

export async function signIn(formData: FormData): Promise<SignInResult> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const challengeToken = String(formData.get("challengeToken") ?? "");
  const challengeAnswer = String(formData.get("challengeAnswer") ?? "");
  const remember = formData.get("remember") === "on" || formData.get("remember") === "true";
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

  // The password is right, but the account may still owe a second factor.
  if (user.totpEnabledAt && user.totpSecret) {
    await recordAttempt({ username, ip, userAgent, outcome: "TOTP_REQUIRED" });
    await audit({
      actorId: user.id,
      actorName: user.fullName,
      action: "LOGIN_TOTP_REQUIRED",
      entityType: "User",
      entityId: user.id,
      summary: `Password accepted for ${username}; waiting for the authenticator code (${ip})`,
    });
    return { requiresTotp: true, ticket: await createPendingFactor({ userId: user.id, username: user.username, remember }) };
  }

  await clearFailures(user.id);
  await createSession({ userId: user.id, username: user.username }, remember);
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), lastLoginIp: ip },
  });
  await recordAttempt({ username, ip, userAgent, outcome: "SUCCESS" });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    action: "LOGIN",
    entityType: "User",
    entityId: user.id,
    summary: `${user.fullName} signed in from ${ip} (${userAgent})`,
  });

  return { success: true, redirectTo: landingPage(user) };
}

/* ------------------------------------------------------- second factor */

export type TotpSignInResult =
  | { success: true; redirectTo: string }
  | { error: string; requiresTotp: true; ticket: string };

/**
 * Completes a sign-in whose password was already accepted. The ticket names the
 * account and nothing else; the code is checked against the enrolled secret.
 */
export async function verifySignInTotp(formData: FormData): Promise<TotpSignInResult> {
  const ticket = String(formData.get("ticket") ?? "");
  const code = String(formData.get("code") ?? "").replace(/\s+/g, "");
  const { ip, userAgent } = await requestContext();

  const pending = await readPendingFactor(ticket);
  if (!pending) return { error: "This sign-in has expired. Enter your password again.", requiresTotp: true, ticket: "" };

  const user = await prisma.user.findUnique({
    where: { id: pending.userId },
    include: { roles: { include: { role: true } } },
  });
  if (!user || !user.isActive || !user.totpSecret) {
    return { error: "This account can no longer complete sign-in. Try again.", requiresTotp: true, ticket };
  }

  if (!verifyTotp(user.totpSecret, code)) {
    await recordAttempt({ username: user.username, ip, userAgent, outcome: "TOTP_FAILED" });
    await audit({
      actorId: user.id,
      actorName: user.fullName,
      action: "LOGIN_TOTP_FAILED",
      entityType: "User",
      entityId: user.id,
      summary: `Wrong authenticator code for ${user.username} from ${ip}`,
    });
    return { error: "That code is not correct. Check the authenticator app and try again.", requiresTotp: true, ticket };
  }

  await clearFailures(user.id);
  await createSession({ userId: user.id, username: user.username }, pending.remember);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), lastLoginIp: ip } });
  await recordAttempt({ username: user.username, ip, userAgent, outcome: "SUCCESS" });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    action: "LOGIN",
    entityType: "User",
    entityId: user.id,
    summary: `${user.fullName} signed in from ${ip} (${userAgent}) with an authenticator code`,
  });

  return { success: true, redirectTo: landingPage(user) };
}

/* ------------------------------------------------ self-service reset */

const RESET_MINUTES = 10;
const RESET_ATTEMPTS = 5;

function masked(value: string): string {
  return value.length >= 4 ? `•••••${value.slice(-3)}` : "•••••";
}

/**
 * Sends a one-time code to the mobile number already on the account holder's
 * record. The answer is deliberately identical whether or not the username
 * exists, so the form cannot be used to discover accounts.
 */
export async function requestPasswordReset(formData: FormData): Promise<{ sent: true; message: string }> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const { ip, userAgent } = await requestContext();
  const message = "If that account has a registered mobile number, a reset code has been sent to it.";
  if (!username) return { sent: true, message };

  // The same per-network throttle the sign-in screen uses, so this cannot be
  // turned into an SMS-bombing or account-discovery tool.
  if (await isIpThrottled(ip)) return { sent: true, message };
  await recordAttempt({ username, ip, userAgent, outcome: "RESET_REQUESTED" });

  const user = await prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      fullName: true,
      isActive: true,
      traineeRecord: { select: { mobile: true } },
    },
  });
  if (!user || !user.isActive) return { sent: true, message };

  // A staff account is linked from the Staff row rather than declared as a back
  // relation on User, so it is looked up separately.
  const staffRow = user.traineeRecord
    ? null
    : await prisma.staff.findFirst({ where: { userId: user.id }, select: { mobile: true } });
  const mobile = user.traineeRecord?.mobile ?? staffRow?.mobile ?? null;
  if (!mobile) {
    await audit({
      actorId: user.id,
      actorName: user.fullName,
      action: "RESET_UNAVAILABLE",
      entityType: "User",
      entityId: user.id,
      summary: `Password reset requested for ${user.username} but no mobile number is on record`,
    });
    return { sent: true, message };
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetOtpHash: await bcrypt.hash(code, 8),
      resetOtpExpires: new Date(Date.now() + RESET_MINUTES * 60_000),
      resetOtpAttempts: 0,
    },
  });

  const result = await sendSms(
    mobile,
    `PTC Akola ERP: your password reset code is ${code}. It expires in ${RESET_MINUTES} minutes. If you did not ask for this, tell the Administrative Officer.`
  );

  await prisma.smsMessage
    .create({
      data: {
        to: mobile,
        recipient: user.fullName,
        category: "MANUAL",
        body: "Password reset code",
        status: result.ok ? result.status : "FAILED",
        providerId: result.providerId ?? null,
        error: result.error ?? null,
        sentByName: "Self-service reset",
      },
    })
    .catch(() => undefined);

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    action: "RESET_REQUESTED",
    entityType: "User",
    entityId: user.id,
    summary: `Password reset code ${result.ok ? "sent" : "could not be sent"} to ${masked(mobile)} for ${user.username}${result.error ? `: ${result.error}` : ""}`,
  });

  return { sent: true, message: result.ok ? `A code has been sent to ${masked(mobile)}.` : message };
}

export type ResetResult = { success: true; redirectTo: string } | { error: string };

/** Completes a reset with the code from the SMS and the new password. */
export async function completePasswordReset(formData: FormData): Promise<ResetResult> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (newPassword.length < 10 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
    return { error: "New password must be at least 10 characters and include a letter and a number." };
  }
  if (newPassword !== confirmPassword) return { error: "The two passwords do not match." };

  const invalid = { error: "That code is not valid. Request a new one." };
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !user.resetOtpHash || !user.resetOtpExpires) return invalid;
  if (user.resetOtpExpires.getTime() < Date.now()) return { error: "That code has expired. Request a new one." };
  if (user.resetOtpAttempts >= RESET_ATTEMPTS) return { error: "Too many wrong codes. Request a new one." };

  const matches = await bcrypt.compare(code, user.resetOtpHash);
  if (!matches) {
    await prisma.user.update({ where: { id: user.id }, data: { resetOtpAttempts: { increment: 1 } } });
    return invalid;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await bcrypt.hash(newPassword, 10),
      mustChangePassword: false,
      resetOtpHash: null,
      resetOtpExpires: null,
      resetOtpAttempts: 0,
      failedLoginCount: 0,
      lockedUntil: null,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    action: "PASSWORD_RESET",
    entityType: "User",
    entityId: user.id,
    summary: `${user.fullName} reset their password with a code sent to their registered mobile number`,
  });

  return { success: true, redirectTo: "/login?reset=1" };
}

export async function signOut() {
  await destroySession();
  redirect("/login");
}

export type ChangePasswordResult = { success: true; redirectTo: string } | { error: string };

export async function changeOwnPassword(formData: FormData): Promise<ChangePasswordResult> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has expired. Sign in again." };

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!currentPassword || !newPassword) return { error: "Enter your current and new passwords." };
  if (newPassword.length < 10 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
    return { error: "New password must be at least 10 characters and include a letter and a number." };
  }
  if (newPassword !== confirmPassword) return { error: "The new passwords do not match." };
  if (newPassword === currentPassword) return { error: "Choose a password different from the current one." };

  const record = await prisma.user.findUnique({ where: { id: user.id } });
  if (!record) return { error: "Account not found." };
  const matches = await bcrypt.compare(currentPassword, record.passwordHash);
  if (!matches) return { error: "Current password is incorrect." };

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, 10), mustChangePassword: false },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    action: "CHANGE_PASSWORD",
    entityType: "User",
    entityId: user.id,
    summary: `${user.fullName} changed their own password`,
  });

  const developer = user.roles.some((assignment) => assignment.code === "DEVELOPER");
  const trainee = user.roles.some((assignment) => assignment.code === "TRAINEE");
  return { success: true, redirectTo: developer ? "/developer" : trainee ? "/my" : "/dashboard" };
}
