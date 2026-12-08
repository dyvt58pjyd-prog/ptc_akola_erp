"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { can, getCurrentUser, isDeveloper } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { activateLicenseKey, installationId, normaliseInstallationId } from "@/lib/license";
import { issueLicenseKey, hasIssuingKey, privateKeyPath } from "@/lib/vendor-license";
import { saveSettings, SETTING_KEYS, type SettingKey } from "@/lib/settings";
import { field, numberField } from "@/lib/form";

async function developerGuard(permission: string) {
  const user = await getCurrentUser();
  if (!user) return { user: null, error: "Your session has expired. Sign in again." };
  if (!isDeveloper(user)) return { user: null, error: "This action is reserved for the developer account." };
  if (!can(user, permission)) return { user: null, error: "You do not have permission for this action." };
  return { user, error: null };
}

export type IssueLicenseResult =
  | { success: true; message: string; key: string; issuedTo: string; plan: string; installationId: string; expiresAt: string }
  | { error: string };

export async function issueLicense(formData: FormData): Promise<IssueLicenseResult> {
  const { user, error } = await developerGuard("developer.license");
  if (error || !user) return { error: error ?? "Not permitted." };

  if (!hasIssuingKey()) {
    return {
      error: `The signing key is missing. Place the vendor's Ed25519 private key at ${privateKeyPath()} or set LICENSE_PRIVATE_KEY.`,
    };
  }

  const issuedTo = field(formData, "issuedTo");
  const plan = field(formData, "plan") || "PTC ERP — Annual";
  const days = Math.round(numberField(formData, "days", 365));
  const note = field(formData, "note") || null;
  const unbound = field(formData, "unbound") === "on";
  const rawInstallation = field(formData, "installationId");

  if (issuedTo.length < 2) return { error: "Enter the customer or installation name the licence is issued to." };
  if (issuedTo.length > 160) return { error: "The customer name is too long (160 characters maximum)." };
  if (!Number.isFinite(days) || days < 1 || days > 3650) {
    return { error: "The term must be between 1 and 3650 days." };
  }
  if (plan.length > 80) return { error: "The plan label is too long (80 characters maximum)." };

  let target = "*";
  if (!unbound) {
    const cleaned = rawInstallation.replace(/[^a-fA-F0-9]/g, "");
    if (!rawInstallation) {
      return { error: "Enter the customer's installation ID, or tick “runs on any machine”." };
    }
    if (cleaned.length !== 16) {
      return { error: "An installation ID is 16 hexadecimal characters, shown as XXXX-XXXX-XXXX-XXXX." };
    }
    target = normaliseInstallationId(cleaned);
  }

  let issued;
  try {
    issued = issueLicenseKey({ to: issuedTo, days, installationId: target, plan });
  } catch (cause) {
    return { error: cause instanceof Error ? cause.message : "The licence key could not be signed." };
  }

  await prisma.issuedLicense.create({
    data: {
      key: issued.key,
      issuedTo,
      plan,
      installationId: target,
      days,
      note,
      issuedByName: user.fullName,
      expiresAt: issued.expiresAt,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "developer.license",
    action: "LICENSE_ISSUED",
    entityType: "IssuedLicense",
    summary: `Issued a ${days}-day licence to ${issuedTo} for ${target === "*" ? "any machine" : target} (${plan})`,
    after: { issuedTo, plan, days, installationId: target, expiresAt: issued.expiresAt.toISOString() },
  });

  revalidatePath("/developer/license");
  revalidatePath("/license");

  const until = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    dateStyle: "long",
  }).format(issued.expiresAt);

  return {
    success: true,
    message: `Licence issued to ${issuedTo}, valid until ${until}.`,
    key: issued.key,
    issuedTo,
    plan,
    installationId: target,
    expiresAt: issued.expiresAt.toISOString(),
  };
}

/** Activates an issued key on this server (the common case: the vendor is also the installer). */
export async function activateIssuedLicense(formData: FormData) {
  const { user, error } = await developerGuard("developer.license");
  if (error || !user) return { error: error ?? "Not permitted." };

  const key = field(formData, "key");
  if (!key) return { error: "Missing licence key." };

  const result = await activateLicenseKey(key, { fullName: user.fullName });
  if (!result.ok) {
    await audit({
      actorId: user.id,
      actorName: user.fullName,
      capability: "developer.license",
      action: "LICENSE_REJECTED",
      entityType: "License",
      summary: `Licence key rejected from the developer console: ${result.error}`,
      reason: result.error,
    });
    revalidatePath("/developer/license");
    return { error: result.error };
  }

  await prisma.issuedLicense.updateMany({
    where: { key: key.replace(/\s+/g, "") },
    data: { activatedAt: new Date() },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "developer.license",
    action: "LICENSE_ACTIVATED",
    entityType: "License",
    summary: `Activated ${result.payload.to} on installation ${await installationId()} until ${result.expiresAt.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" })}`,
  });

  revalidatePath("/developer/license");
  revalidatePath("/license");
  revalidatePath("/dashboard");

  const until = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    dateStyle: "long",
  }).format(result.expiresAt);

  return { success: true, message: `Licence for ${result.payload.to} is active on this server until ${until}.` };
}

export async function saveApplicationSettings(formData: FormData) {
  const { user, error } = await developerGuard("developer.settings");
  if (error || !user) return { error: error ?? "Not permitted." };

  const values = {} as Partial<Record<SettingKey, string>>;
  for (const key of SETTING_KEYS) {
    const value = field(formData, key);
    if (value.length > 500) return { error: "A setting value is too long (500 characters maximum)." };
    values[key] = value;
  }

  if (!values["institution.name.en"]) return { error: "The institution name is required." };
  if (!values["institution.name.mr"]) return { error: "The Marathi institution name is required." };

  const email = values["institution.email"] ?? "";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "The institution email address is not valid." };
  }
  const vendorEmail = values["vendor.email"] ?? "";
  if (vendorEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vendorEmail)) {
    return { error: "The support email address is not valid." };
  }

  const days = Number(values["licence.defaultDays"] ?? "365");
  if (!Number.isFinite(days) || days < 1 || days > 3650) {
    return { error: "The default licence term must be between 1 and 3650 days." };
  }
  values["licence.defaultDays"] = String(Math.round(days));

  await saveSettings(values, user.fullName);
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "developer.settings",
    action: "SETTINGS_UPDATED",
    entityType: "Setting",
    summary: `Updated application settings (${SETTING_KEYS.length} values)`,
    after: values,
  });

  revalidatePath("/", "layout");
  revalidatePath("/developer/settings");
  revalidatePath("/developer");
  revalidatePath("/license");

  return { success: true, message: "Settings saved." };
}

/* --------------------------------------------------------- housekeeping */

/**
 * Retention for the security log. `AuditLog` is append-only and is never pruned
 * here; `LoginAttempt` is operational telemetry, so old rows can be cleared once
 * they have served their purpose. The action reports what it removed.
 */
export async function pruneSecurityHistory(formData: FormData) {
  const { user, error } = await developerGuard("developer.console");
  if (error || !user) return { error: error ?? "Not permitted." };

  const days = Math.min(3650, Math.max(30, Number(field(formData, "days")) || 180));
  const cutoff = new Date(Date.now() - days * 86_400_000);

  const [attempts, sms] = await Promise.all([
    prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    prisma.smsMessage.deleteMany({ where: { createdAt: { lt: cutoff }, status: "FAILED" } }),
  ]);

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "developer.console",
    action: "PRUNE_SECURITY_LOG",
    entityType: "LoginAttempt",
    summary: `Removed ${attempts.count} sign-in attempt(s) and ${sms.count} failed SMS row(s) older than ${days} days`,
    after: { days, attempts: attempts.count, sms: sms.count },
  });

  revalidatePath("/developer");
  return {
    success: true,
    message: `Removed ${attempts.count} sign-in attempt(s) and ${sms.count} failed SMS row(s) older than ${days} days. The audit trail was not touched.`,
  };
}
