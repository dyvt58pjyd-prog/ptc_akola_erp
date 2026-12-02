import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { LICENSE_PUBLIC_KEY } from "./license-key";
import type { LicensePayload } from "./license";

/**
 * Vendor-side licence issuing, used by the developer console.
 *
 * The Ed25519 private key is read from the vendor machine at request time
 * (`keys/license-private.pem`, or LICENSE_PRIVATE_KEY_PATH / LICENSE_PRIVATE_KEY).
 * It is never bundled into the browser or into the public assets, and the
 * customer installation verifies keys with the public key only. That is why the
 * private key must not be shipped with a customer copy of this app.
 */

const PREFIX = "PTC-LIC1";

export function privateKeyPath(): string {
  return process.env.LICENSE_PRIVATE_KEY_PATH || path.join(process.cwd(), "keys", "license-private.pem");
}

export function hasIssuingKey(): boolean {
  if (process.env.LICENSE_PRIVATE_KEY) return true;
  try {
    return fs.existsSync(privateKeyPath());
  } catch {
    return false;
  }
}

function readPrivateKey(): crypto.KeyObject {
  const inline = process.env.LICENSE_PRIVATE_KEY;
  const pem = inline ? inline.replace(/\\n/g, "\n") : fs.readFileSync(privateKeyPath(), "utf8");
  return crypto.createPrivateKey(pem);
}

function base64url(buffer: Buffer): string {
  return Buffer.from(buffer).toString("base64url");
}

export type IssueInput = {
  to: string;
  days: number;
  installationId: string;
  plan: string;
};

export type IssuedKey = {
  key: string;
  payload: LicensePayload;
  expiresAt: Date;
};

/**
 * Signs a new licence key. The payload is countersigned and checked against the
 * shipped public key before it is returned, so a mismatched key pair is caught
 * at issuing time rather than on the customer's machine.
 */
export function issueLicenseKey(input: IssueInput): IssuedKey {
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAtSeconds = issuedAt + Math.round(input.days * 86_400);
  const payload: LicensePayload = {
    v: 1,
    to: input.to,
    iid: input.installationId,
    plan: input.plan,
    iat: issuedAt,
    exp: expiresAtSeconds,
  };

  const signed = `${PREFIX}.${base64url(Buffer.from(JSON.stringify(payload)))}`;
  const signature = crypto.sign(null, Buffer.from(signed), readPrivateKey());
  const key = `${signed}.${base64url(signature)}`;

  const verified = crypto.verify(
    null,
    Buffer.from(signed),
    LICENSE_PUBLIC_KEY,
    Buffer.from(base64url(signature), "base64url")
  );
  if (!verified) {
    throw new Error(
      "The signing key does not match the public key embedded in the application. Restore the vendor's private key, or rebuild the app with the matching public key."
    );
  }

  return { key, payload, expiresAt: new Date(expiresAtSeconds * 1000) };
}
