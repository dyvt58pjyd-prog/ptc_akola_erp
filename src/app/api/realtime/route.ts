import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { realtimeConfigured, sealAuditTick } from "@/lib/neon-realtime";

export const dynamic = "force-dynamic";

/**
 * Issues a fresh short-lived Realtime capability for the signed-in account.
 * Sealed queries are bearer credentials, so this response must stay private.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!realtimeConfigured()) return NextResponse.json({ error: "Realtime is not configured" }, { status: 503 });

  try {
    const sealed = await sealAuditTick();
    if (!sealed) return NextResponse.json({ error: "Realtime is not configured" }, { status: 503 });
    return NextResponse.json(
      { sealed },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch {
    return NextResponse.json({ error: "Could not issue a Realtime capability" }, { status: 500 });
  }
}
