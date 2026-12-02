"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { SealedLiveQuery } from "@neon/realtime/client";
import type { AuditTick } from "@/lib/neon-realtime";

/**
 * Keeps the open screen in step with every other device using the same server.
 * The server only says that something changed; the router re-fetches the current
 * page, so the normal role-based guards still decide what the account may see.
 *
 * Two transports are used: a Neon Realtime live query on the audit trail when
 * the installation has Realtime credentials, and the local SSE bus otherwise
 * (and as a fallback). Both only signal; neither sends record data.
 *
 * A refresh is deferred while a field is focused, so typing in a form is never
 * interrupted; it runs as soon as the field is left.
 */
export default function LiveSync({
  realtime,
}: {
  realtime?: { url: string; sealed: SealedLiveQuery<AuditTick> };
}) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(false);
  const editing = useRef(false);

  useEffect(() => {
    let disposed = false;
    let stopRealtime: (() => void) | undefined;

    const refresh = () => {
      if (disposed) return;
      if (editing.current || document.visibilityState !== "visible") {
        pending.current = true;
        return;
      }
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (!disposed) router.refresh();
      }, 250);
    };

    // With Neon Realtime connected the SSE bus would be a second poller doing a
    // database query every second for nothing, so it is only started as a fallback.
    const source = realtime ? null : new EventSource("/api/events");
    source?.addEventListener("change", refresh);

    if (realtime) {
      let cancelled = false;
      void (async () => {
        try {
          const { createRealtimeClient } = await import("@neon/realtime/client");
          if (cancelled) return;
          const client = createRealtimeClient({ url: realtime.url });
          const subscription = client.subscribe(realtime.sealed);
          let primed = false;
          let renewal: ReturnType<typeof setTimeout> | null = null;

          const scheduleRenewal = (expiresAt: number) => {
            if (renewal) clearTimeout(renewal);
            // Capabilities are short-lived (~60s): renew with 10s to spare.
            const wait = Math.max(expiresAt - Date.now() - 10_000, 5_000);
            renewal = setTimeout(() => {
              void fetch("/api/realtime", { cache: "no-store" })
                .then((response) => (response.ok ? response.json() : null))
                .then((body: { sealed?: SealedLiveQuery<AuditTick> } | null) => {
                  if (!body?.sealed || disposed) return;
                  void subscription.renew(body.sealed).then(() => scheduleRenewal(body.sealed!.expiresAt));
                })
                .catch(() => undefined);
            }, wait);
          };

          subscription.onChange(({ status }) => {
            if (status !== "live") return;
            if (!primed) {
              primed = true;
              scheduleRenewal(realtime.sealed.expiresAt);
              return;
            }
            refresh();
          });

          stopRealtime = () => {
            cancelled = true;
            if (renewal) clearTimeout(renewal);
            subscription.unsubscribe();
            client.close();
          };
        } catch {
          // The SSE fallback above already covers this screen.
        }
      })();
    }

    const startEditing = () => {
      editing.current = true;
    };
    const stopEditing = () => {
      editing.current = false;
      if (pending.current) {
        pending.current = false;
        refresh();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && pending.current) {
        pending.current = false;
        refresh();
      }
    };

    document.addEventListener("focusin", startEditing);
    document.addEventListener("focusout", stopEditing);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      disposed = true;
      source?.close();
      stopRealtime?.();
      document.removeEventListener("focusin", startEditing);
      document.removeEventListener("focusout", stopEditing);
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [router, realtime]);

  return null;
}
