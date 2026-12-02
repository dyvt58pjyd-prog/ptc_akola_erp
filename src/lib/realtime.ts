import { prisma } from "./prisma";

/**
 * Cross-device change notifications.
 *
 * Every client is a window onto the same server and database, so "sync" is just
 * "tell the open screens to re-fetch". Mutations already write the append-only
 * audit trail; one shared poller watches that trail (one lightweight query per
 * second for the whole process, not per client) and fans a change event out to
 * every connected screen. Sign-ins are excluded so a login elsewhere does not
 * make every register flicker.
 *
 * The bus is in-process. Run one application instance per database: that is how
 * a centre installation is deployed, and it keeps this simple and dependency-free.
 */

type Listener = () => void;

const listeners = new Set<Listener>();
let revision: number | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let checking = false;

async function check(): Promise<void> {
  if (checking || listeners.size === 0) return;
  checking = true;
  try {
    const next = await prisma.auditLog.count({
      where: { NOT: { action: { startsWith: "LOGIN" } } },
    });
    if (revision === null) {
      revision = next;
      return;
    }
    if (next !== revision) {
      revision = next;
      for (const listener of listeners) listener();
    }
  } catch {
    // A transient database error: the next tick tries again.
  } finally {
    checking = false;
  }
}

function ensureTimer(): void {
  if (timer) return;
  timer = setInterval(() => {
    void check();
  }, 1000);
  timer.unref?.();
}

/** Registers a screen. The returned function removes it. */
export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  ensureTimer();
  void check();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}
