"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { generateTotpSecret, otpauthUri, verifyTotp } from "@/lib/totp";

/**
 * Two-factor authentication management for the signed-in account.
 *
 * Enrolment is a two-step handshake: the secret is stored when enrolment starts
 * but `totpEnabledAt` is only written once a live code from the authenticator
 * proves the user can generate one. Turning it off needs the password again, so
 * a walked-away session cannot strip the second factor.
 */

export type TotpStart = { secret: string; uri: string } | { error: string };

export async function startTotpEnrolment(): Promise<TotpStart> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has expired. Sign in again." };

  const secret = generateTotpSecret();
  await prisma.user.update({ where: { id: user.id }, data: { totpSecret: secret } });
  return { secret, uri: otpauthUri(secret, user.username) };
}

export async function confirmTotpEnrolment(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has expired. Sign in again." };

  const code = field(formData, "code");
  const record = await prisma.user.findUnique({ where: { id: user.id }, select: { totpSecret: true } });
  if (!record?.totpSecret) return { error: "Start the setup again — no secret is waiting." };

  if (!verifyTotp(record.totpSecret, code)) {
    return { error: "That code is not correct. Wait for the next one and try again." };
  }

  await prisma.user.update({ where: { id: user.id }, data: { totpEnabledAt: new Date() } });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    action: "ENABLE_2FA",
    entityType: "User",
    entityId: user.id,
    summary: `${user.fullName} enabled authenticator-app two-factor authentication`,
  });

  revalidatePath("/security");
  return { success: true, message: "Two-factor authentication is now on for this account." };
}

export async function disableTotp(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has expired. Sign in again." };

  const password = field(formData, "password");
  const record = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!record) return { error: "Account not found." };
  if (!(await bcrypt.compare(password, record.passwordHash))) {
    return { error: "Current password is incorrect." };
  }

  await prisma.user.update({ where: { id: user.id }, data: { totpEnabledAt: null, totpSecret: null } });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    action: "DISABLE_2FA",
    entityType: "User",
    entityId: user.id,
    summary: `${user.fullName} disabled two-factor authentication`,
  });

  revalidatePath("/security");
  return { success: true, message: "Two-factor authentication is off for this account." };
}
