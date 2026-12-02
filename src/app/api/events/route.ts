import { readSession } from "@/lib/session";
import { subscribe } from "@/lib/realtime";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Server-sent events for every signed-in screen. A message means "something
 * changed"; the client re-fetches the page it is on. No data is sent over the
 * stream, so the normal page-level authorisation still decides what is visible.
 */
export async function GET(request: Request) {
  const session = await readSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  const encoder = new TextEncoder();
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let unsubscribe: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // The browser went away between the check and the write.
        }
      };

      // Tell EventSource how long to wait before reconnecting.
      write("retry: 3000\n\n");

      unsubscribe = subscribe(() => write(`event: change\ndata: ${Date.now()}\n\n`));
      heartbeat = setInterval(() => write(": keep-alive\n\n"), 20_000);
      heartbeat.unref?.();

      request.signal.addEventListener("abort", () => {
        if (heartbeat) clearInterval(heartbeat);
        unsubscribe?.();
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      });
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      unsubscribe?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
