"use client";

import { useEffect, useState } from "react";

/**
 * Counts a figure up from zero when it first appears.
 *
 * The server renders the final number, so a reader without JavaScript — or one
 * who asked for reduced motion — sees the true value straight away. Only the
 * first paint after hydration counts up, and it stops at the exact figure.
 */
export default function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (!Number.isFinite(value)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const start = performance.now();
    const duration = 620;
    let frame = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setShown(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{shown.toLocaleString("en-IN")}</>;
}
