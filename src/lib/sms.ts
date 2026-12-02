/**
 * sent.dm client. Every outbound SMS of the centre goes through here so the
 * number is normalised in one place, the API key never leaves the server and a
 * failed send reports the provider's own message instead of a silent nothing.
 *
 * API: POST https://api.sent.dm/v3/messages  { to: [...], text, channel: ["sms"] }
 */

const ENDPOINT = "https://api.sent.dm/v3/messages";
const TIMEOUT_MS = 10_000;

export type SmsResult = {
  ok: boolean;
  status: string; // QUEUED on acceptance, FAILED on a refusal
  providerId?: string | null;
  error?: string | null;
  code?: string | null;
};

/** Indian mobile numbers in E.164, which is the only form sent.dm accepts. */
export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return `+${digits}`;
  return null;
}

export function smsKeyPresent(): boolean {
  return Boolean(process.env.SENTDM_API_KEY);
}

async function request(path: string, init?: RequestInit) {
  const key = process.env.SENTDM_API_KEY;
  if (!key) throw new Error("SENTDM_API_KEY is not set on the server.");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`https://api.sent.dm${path}`, {
      ...init,
      headers: { "x-api-key": key, "Content-Type": "application/json", ...(init?.headers ?? {}) },
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

/** One message to one number. Free-form text; sent.dm queues it and returns an id. */
export async function sendSms(to: string, text: string): Promise<SmsResult> {
  const phone = normalizePhone(to);
  if (!phone) return { ok: false, status: "FAILED", error: "Not a valid mobile number." };
  if (!smsKeyPresent()) return { ok: false, status: "FAILED", error: "SMS is not configured: SENTDM_API_KEY is missing." };

  try {
    const response = await request("/v3/messages", {
      method: "POST",
      body: JSON.stringify({ to: [phone], text, channel: ["sms"] }),
    });

    const payload = (await response.json().catch(() => null)) as
      | { success?: boolean; status?: number; data?: { status?: string; recipients?: { message_id?: string }[] }; error?: { code?: string; message?: string } }
      | null;

    if (!response.ok || !payload?.success) {
      return {
        ok: false,
        status: "FAILED",
        code: payload?.error?.code ?? null,
        error: payload?.error?.message ?? `sent.dm refused the message (HTTP ${response.status}).`,
      };
    }

    return {
      ok: true,
      status: payload.data?.status ?? "QUEUED",
      providerId: payload.data?.recipients?.[0]?.message_id ?? null,
    };
  } catch (cause) {
    const aborted = cause instanceof Error && cause.name === "AbortError";
    return {
      ok: false,
      status: "FAILED",
      error: aborted ? "sent.dm did not respond within 10 seconds." : "Could not reach sent.dm.",
    };
  }
}

export type ProviderStatus = {
  keyPresent: boolean;
  reachable: boolean;
  account: string | null;
  smsConfigured: boolean;
  sendingNumber: string | null;
  error: string | null;
};

/** What sent.dm says about this account: used by /alerts to show what is missing. */
export async function providerStatus(): Promise<ProviderStatus> {
  const base: ProviderStatus = {
    keyPresent: smsKeyPresent(),
    reachable: false,
    account: null,
    smsConfigured: false,
    sendingNumber: null,
    error: null,
  };
  if (!base.keyPresent) return { ...base, error: "SENTDM_API_KEY is not set on the server." };

  try {
    const response = await request("/v3/me");
    const payload = (await response.json().catch(() => null)) as
      | {
          success?: boolean;
          data?: {
            name?: string;
            sending_phone_number?: string | null;
            channels?: { sms?: { configured?: boolean } };
          };
          error?: { message?: string };
        }
      | null;

    if (!response.ok || !payload?.success) {
      return { ...base, error: payload?.error?.message ?? `sent.dm answered HTTP ${response.status}.` };
    }

    return {
      ...base,
      reachable: true,
      account: payload.data?.name ?? null,
      smsConfigured: Boolean(payload.data?.channels?.sms?.configured),
      sendingNumber: payload.data?.sending_phone_number ?? null,
    };
  } catch (cause) {
    const aborted = cause instanceof Error && cause.name === "AbortError";
    return { ...base, error: aborted ? "sent.dm did not respond within 10 seconds." : "Could not reach sent.dm." };
  }
}
