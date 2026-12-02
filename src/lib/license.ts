import crypto from "node:crypto";
import { prisma } from "./prisma";
import { LICENSE_PUBLIC_KEY } from "./license-key";

/**
 * Offline software licensing.
 *
 * A licence key is `PTC-LIC1.<payload>.<signature>`: a small JSON payload signed
 * with the vendor's Ed25519 private key. The app holds only the public key, so it
 * can verify a key without calling home, and a customer cannot mint or edit one.
 *
 * Every key carries `exp` — one year for a sold copy. Renewal is the vendor
 * issuing a fresh key; pasting it on /license replaces the stored term.
 */

/** Days a new installation may be used before a licence key is required. */
export const TRIAL_DAYS = 30;
/** Days left at which the interface starts warning about renewal. */
export const RENEW_WARN_DAYS = 30;
/** Days after expiry during which the system stays usable while renewal is arranged. */
export const GRACE_DAYS = 7;

const PREFIX = "PTC-LIC1";
const ROW_ID = "current";

export type LicensePayload = {
  v: number;
  to: string;
  iid: string;
  plan?: string;
  iat: number;
  exp: number;
};

export type LicenseState = "TRIAL" | "ACTIVE" | "EXPIRING" | "GRACE" | "EXPIRED" | "INVALID";

export type LicenseStatus = {
  state: LicenseState;
  blocked: boolean;
  message: string;
  daysLeft: number;
  expiresAt: Date | null;
  issuedTo: string | null;
  plan: string | null;
  installationId: string;
  trialEndsAt: Date | null;
  usingTrial: boolean;
  key: string | null;
};

export type VerifyResult = { ok: true; payload: LicensePayload } | { ok: false; error: string };

/** XXXX-XXXX-XXXX-XXXX from any spelling of an installation id. */
export function normaliseInstallationId(value: string): string {
  const hex = value.replace(/[^a-fA-F0-9]/g, "").toUpperCase();
  return hex.match(/.{1,4}/g)?.join("-") ?? value.toUpperCase();
}

/**
 * Identity of this installation, used to bind a licence. It is minted once and
 * stored with the licence record, so rebuilding the app, changing a network card
 * or joining another Wi-Fi network cannot invalidate a paid licence. An existing
 * installation keeps the identity its activated key was issued for.
 */
export async function installationId(): Promise<string> {
  if (process.env.LICENSE_INSTALLATION_ID) {
    return normaliseInstallationId(process.env.LICENSE_INSTALLATION_ID);
  }

  const row = await ensureRow();
  if (row.installationId) return normaliseInstallationId(row.installationId);

  const existing = row.key ? verifySignedKey(row.key) : null;
  const adopted =
    existing?.ok && existing.payload.iid && existing.payload.iid !== "*"
      ? normaliseInstallationId(existing.payload.iid)
      : normaliseInstallationId(crypto.randomBytes(8).toString("hex"));

  // Only one request may mint the identity; everyone else reads what was stored.
  await prisma.license.updateMany({
    where: { id: ROW_ID, installationId: null },
    data: { installationId: adopted },
  });
  const stored = await prisma.license.findUnique({ where: { id: ROW_ID } });
  return normaliseInstallationId(stored?.installationId ?? adopted);
}

/**
 * Signature and format checks only, without the installation binding. Also used
 * to recover the identity that an already-activated key was issued for.
 */
function verifySignedKey(raw: string): VerifyResult {
  const compact = raw.replace(/\s+/g, "");
  if (!compact) return { ok: false, error: "Paste the licence key you received." };

  const parts = compact.split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX) {
    return { ok: false, error: "This is not a PTC Akola ERP licence key." };
  }

  let payload: LicensePayload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as LicensePayload;
  } catch {
    return { ok: false, error: "The licence key is malformed." };
  }

  let valid = false;
  try {
    valid = crypto.verify(
      null,
      Buffer.from(`${parts[0]}.${parts[1]}`),
      LICENSE_PUBLIC_KEY,
      Buffer.from(parts[2], "base64url")
    );
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, error: "The licence key signature is not valid for this software." };

  if (payload.v !== 1 || typeof payload.to !== "string" || typeof payload.exp !== "number") {
    return { ok: false, error: "The licence key is not in a supported format." };
  }

  return { ok: true, payload };
}

/**
 * Checks the signature, the format and the installation binding. Expiry is left to
 * the caller so a stored key that has run out is reported as EXPIRED rather than
 * as a forgery.
 */
export function parseLicenseKey(raw: string, local: string): VerifyResult {
  const verified = verifySignedKey(raw);
  if (!verified.ok) return verified;

  const payload = verified.payload;
  const here = normaliseInstallationId(local);
  if (payload.iid !== "*" && normaliseInstallationId(payload.iid ?? "") !== here) {
    return {
      ok: false,
      error: `This licence was issued for installation ${payload.iid || "unknown"}, but this server is ${here}. Ask the vendor for a key for this installation.`,
    };
  }

  return verified;
}

async function ensureRow() {
  const existing = await prisma.license.findUnique({ where: { id: ROW_ID } });
  if (existing) return existing;
  try {
    return await prisma.license.create({ data: { id: ROW_ID } });
  } catch {
    // Another request created the singleton first.
    const row = await prisma.license.findUnique({ where: { id: ROW_ID } });
    if (!row) throw new Error("The licence record could not be created.");
    return row;
  }
}

/**
 * The licence is checked by every portal layout. Reading and verifying it is a
 * database round-trip per request, so the result is cached briefly; activation
 * clears it immediately.
 */
let licenseCache: { at: number; status: LicenseStatus } | null = null;
const LICENSE_TTL_MS = 5 * 60_000;

export async function getLicenseStatus(): Promise<LicenseStatus> {
  if (licenseCache && Date.now() - licenseCache.at < LICENSE_TTL_MS) return licenseCache.status;
  const status = await computeLicenseStatus();
  licenseCache = { at: Date.now(), status };
  return status;
}

async function computeLicenseStatus(): Promise<LicenseStatus> {
  const row = await ensureRow();
  const local = row.installationId
    ? normaliseInstallationId(row.installationId)
    : await installationId();
  const trialEndsAt = new Date(row.createdAt.getTime() + TRIAL_DAYS * 86_400_000);
  const base = {
    installationId: local,
    key: row.key,
    issuedTo: row.issuedTo,
    plan: row.plan,
    trialEndsAt,
    usingTrial: !row.key,
    expiresAt: row.expiresAt,
  };

  if (!row.key) {
    const daysLeft = Math.ceil((trialEndsAt.getTime() - Date.now()) / 86_400_000);
    if (daysLeft <= 0) {
      return {
        ...base,
        state: "EXPIRED",
        blocked: true,
        daysLeft,
        message: `The ${TRIAL_DAYS}-day evaluation period has ended. Enter a licence key to continue.`,
      };
    }
    return {
      ...base,
      state: "TRIAL",
      blocked: false,
      daysLeft,
      message: `Evaluation period: ${daysLeft} day${daysLeft === 1 ? "" : "s"} left.`,
    };
  }

  const parsed = parseLicenseKey(row.key, local);
  if (!parsed.ok) {
    return {
      ...base,
      state: "INVALID",
      blocked: true,
      daysLeft: 0,
      message: parsed.error,
      issuedTo: row.issuedTo,
    };
  }

  const expiresAt = new Date(parsed.payload.exp * 1000);
  const msLeft = expiresAt.getTime() - Date.now();
  const daysLeft = Math.ceil(msLeft / 86_400_000);

  if (msLeft <= 0) {
    const daysExpired = Math.ceil(-msLeft / 86_400_000);
    if (daysExpired <= GRACE_DAYS) {
      return {
        ...base,
        state: "GRACE",
        blocked: false,
        daysLeft,
        expiresAt,
        issuedTo: parsed.payload.to,
        plan: parsed.payload.plan ?? row.plan,
        message: `The licence expired ${daysExpired} day${daysExpired === 1 ? "" : "s"} ago; the ${GRACE_DAYS}-day grace period is running. Renew now.`,
      };
    }
    return {
      ...base,
      state: "EXPIRED",
      blocked: true,
      daysLeft,
      expiresAt,
      issuedTo: parsed.payload.to,
      plan: parsed.payload.plan ?? row.plan,
      message: `The licence expired on ${expiresAt.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" })}. Enter a renewal key to continue.`,
    };
  }

  return {
    ...base,
    state: daysLeft <= RENEW_WARN_DAYS ? "EXPIRING" : "ACTIVE",
    blocked: false,
    daysLeft,
    expiresAt,
    issuedTo: parsed.payload.to,
    plan: parsed.payload.plan ?? row.plan,
    message:
      daysLeft <= RENEW_WARN_DAYS
        ? `The licence expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}. Arrange a renewal.`
        : `Licence active — ${daysLeft} days remaining.`,
  };
}

export type ActivationResult =
  | { ok: true; payload: LicensePayload; expiresAt: Date }
  | { ok: false; error: string };

/** Validates and stores a licence key, replacing any earlier term. */
export async function activateLicenseKey(
  raw: string,
  actor: { fullName: string }
): Promise<ActivationResult> {
  const parsed = parseLicenseKey(raw, await installationId());
  if (!parsed.ok) return { ok: false, error: parsed.error };

  const expiresAt = new Date(parsed.payload.exp * 1000);
  if (expiresAt.getTime() <= Date.now()) {
    return {
      ok: false,
      error: `That key expired on ${expiresAt.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" })}. Ask the vendor for a renewal.`,
    };
  }

  const key = raw.replace(/\s+/g, "");
  const data = {
    key,
    issuedTo: parsed.payload.to,
    plan: parsed.payload.plan ?? "PTC ERP — Annual",
    issuedAt: new Date(parsed.payload.iat * 1000),
    expiresAt,
    activatedAt: new Date(),
    activatedByName: actor.fullName,
  };

  await prisma.license.upsert({
    where: { id: ROW_ID },
    update: data,
    create: { id: ROW_ID, ...data },
  });
  licenseCache = null;

  return { ok: true, payload: parsed.payload, expiresAt };
}

/** Bilingual one-line notice used by the portal banner and the licence screen. */
export function licenseNotice(status: LicenseStatus, locale: "en" | "mr"): string {
  const mr = locale === "mr";
  const days = Math.abs(status.daysLeft);
  switch (status.state) {
    case "ACTIVE":
      return mr
        ? `परवाना चालू — ${status.daysLeft} दिवस शिल्लक.`
        : `Licence active — ${status.daysLeft} days remaining.`;
    case "TRIAL":
      return mr
        ? `चाचणी कालावधी: ${status.daysLeft} दिवस शिल्लक.`
        : `Evaluation period: ${status.daysLeft} day${status.daysLeft === 1 ? "" : "s"} left.`;
    case "EXPIRING":
      return mr
        ? `परवाना ${status.daysLeft} दिवसांत संपेल. नूतनीकरणाची व्यवस्था करा.`
        : `The licence expires in ${status.daysLeft} day${status.daysLeft === 1 ? "" : "s"}. Arrange a renewal.`;
    case "GRACE":
      return mr
        ? `परवाना ${days} दिवसांपूर्वी संपला; ${GRACE_DAYS} दिवसांचा सवलत कालावधी सुरू आहे. आता नूतनीकरण करा.`
        : `The licence expired ${days} day${days === 1 ? "" : "s"} ago; the ${GRACE_DAYS}-day grace period is running. Renew now.`;
    case "EXPIRED":
      return mr
        ? "परवाना संपला आहे. पुढे वापरण्यासाठी नूतनीकरण की भरा."
        : "The licence has expired. Enter a renewal key to continue.";
    default:
      return mr
        ? "हा परवाना या प्रणालीसाठी वैध नाही. केंद्राचा इंस्टॉलेशन आयडी विक्रेत्याला कळवा."
        : status.message;
  }
}
