import { cookies, headers } from "next/headers";
import { jwtVerify, SignJWT } from "jose";

const COOKIE = "ptc_erp_session";
const EIGHT_HOURS = 8 * 60 * 60 * 1000;
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

export function sessionKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 24) {
    throw new Error("SESSION_SECRET is missing or too short (minimum 24 characters).");
  }
  return new TextEncoder().encode(secret);
}

export type SessionPayload = {
  userId: string;
  username: string;
};

export async function createSession(payload: SessionPayload, remember = false): Promise<void> {
  const ttl = remember ? THIRTY_DAYS : EIGHT_HOURS;
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(remember ? "30d" : "8h")
    .sign(sessionKey());

  // Follow the request's scheme: HTTPS (public site) gets a Secure cookie, while a
  // plain-HTTP centre LAN address still works in a production build.
  const forwarded = (await headers()).get("x-forwarded-proto");
  const secure = forwarded ? forwarded.split(",")[0].trim() === "https" : false;

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: new Date(Date.now() + ttl),
  });
}

export async function readSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey(), { algorithms: ["HS256"] });
    if (typeof payload.userId !== "string" || typeof payload.username !== "string") return null;
    return { userId: payload.userId, username: payload.username };
  } catch {
    return null;
  }
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE);
}

/* ------------------------------------------------- second-factor ticket */

/**
 * A password that has been accepted but not yet completed: the account uses
 * two-factor authentication and the session is only created once the code is
 * verified. The ticket carries no permissions and lives for five minutes.
 */
export type PendingFactor = {
  userId: string;
  username: string;
  remember: boolean;
};

export async function createPendingFactor(payload: PendingFactor): Promise<string> {
  return new SignJWT({ ...payload, purpose: "totp" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(sessionKey());
}

export async function readPendingFactor(token: string): Promise<PendingFactor | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey(), { algorithms: ["HS256"] });
    if (payload.purpose !== "totp") return null;
    if (typeof payload.userId !== "string" || typeof payload.username !== "string") return null;
    return { userId: payload.userId, username: payload.username, remember: payload.remember === true };
  } catch {
    return null;
  }
}
