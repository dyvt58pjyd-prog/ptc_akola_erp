import { createRealtime, rawSql } from "@neon/realtime/server";
import type { SealedLiveQuery } from "@neon/realtime/client";

/**
 * Neon Realtime: a live SQL query over the append-only audit trail. The server
 * seals the query (no network call) and hands the short-lived capability to the
 * browser, which subscribes over one WebSocket. Whenever an audited change is
 * committed — from any device, any app instance — every open screen refreshes.
 *
 * The existing SSE bus stays in place as a fallback for installs that have no
 * Neon Realtime credentials (e.g. an on-premise server).
 */

export type AuditTick = { n: number; latest: string | null };

const DB = process.env.NEON_DATABASE ?? "neondb";

export function realtimeConfigured(): boolean {
  return Boolean(process.env.NEON_REALTIME_URL && process.env.NEON_REALTIME_SECRET);
}

export function realtimeUrl(): string | null {
  return process.env.NEON_REALTIME_URL ?? null;
}

export async function sealAuditTick(): Promise<SealedLiveQuery<AuditTick> | null> {
  const secret = process.env.NEON_REALTIME_SECRET;
  if (!secret) return null;
  const realtime = createRealtime({ secret, db: DB });
  return realtime.seal({
    query: rawSql<AuditTick>(
      'SELECT count(*)::int AS n, max("createdAt")::text AS latest FROM "AuditLog"'
    ),
  });
}
