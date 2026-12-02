import LiveSync from "./LiveSync";
import { realtimeConfigured, realtimeUrl, sealAuditTick } from "@/lib/neon-realtime";

/**
 * Server wrapper: seal the audit live query and hand it to the client once per
 * request. If Neon Realtime is not configured or sealing fails, the client
 * still keeps the SSE fallback, so live refresh never disappears.
 */
export default async function RealtimeSync() {
  if (!realtimeConfigured()) return <LiveSync />;
  try {
    const sealed = await sealAuditTick();
    const url = realtimeUrl();
    if (!sealed || !url) return <LiveSync />;
    return <LiveSync realtime={{ url, sealed }} />;
  } catch {
    return <LiveSync />;
  }
}
