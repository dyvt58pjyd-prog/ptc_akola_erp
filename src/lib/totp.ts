/**
 * RFC 6238 time-based one-time passwords, implemented on node:crypto so the
 * application carries no extra dependency for its second factor.
 *
 * A 20-byte secret in base32 is what every authenticator app expects; the codes
 * are 6 digits over a 30-second step, checked across one step either side to
 * allow for a little clock drift.
 */

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const DIGITS = 6;

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, "").toUpperCase().replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const character of clean) {
    const index = ALPHABET.indexOf(character);
    if (index === -1) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

function codeForCounter(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter % 2 ** 32, 4);
  const digest = createHmac("sha1", key).update(buffer).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** DIGITS).padStart(DIGITS, "0");
}

/** The code an authenticator app shows right now. Used by tests and the UI hint. */
export function currentTotp(secret: string, at = Date.now()): string {
  return codeForCounter(secret, Math.floor(at / 1000 / STEP_SECONDS));
}

/** True when `token` is the current code, or the one either side of it. */
export function verifyTotp(secret: string, token: string, window = 1, at = Date.now()): boolean {
  const supplied = token.replace(/\D/g, "");
  if (supplied.length !== DIGITS) return false;
  const step = Math.floor(at / 1000 / STEP_SECONDS);
  const expected = Buffer.from(supplied);
  for (let drift = -window; drift <= window; drift += 1) {
    const candidate = Buffer.from(codeForCounter(secret, step + drift));
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) return true;
  }
  return false;
}

/** The `otpauth://` URI an authenticator app enrols from. */
export function otpauthUri(secret: string, account: string, issuer = "PTC Akola ERP"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: String(DIGITS),
    period: String(STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
