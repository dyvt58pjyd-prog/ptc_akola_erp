"use client";

import { useEffect, useRef } from "react";

/**
 * The sign-in screen's depth layer.
 *
 * A pointer moves a pair of CSS variables (`--tx`, `--ty`, each −1…1) on the
 * shell; the stylesheet turns those into a small rotation of the card and a
 * counter-parallax on the brand and the ambient light. Nothing is measured or
 * stored per frame beyond two numbers, and the whole effect switches itself off
 * on touch devices and when the reader asks for reduced motion.
 */
export default function LoginScene({ children }: { children: React.ReactNode }) {
  const shell = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = shell.current;
    if (!node) return;

    const finePointer = window.matchMedia("(pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!finePointer.matches || reducedMotion.matches) return;

    let frame = 0;
    let x = 0;
    let y = 0;

    const apply = () => {
      frame = 0;
      node.style.setProperty("--tx", x.toFixed(3));
      node.style.setProperty("--ty", y.toFixed(3));
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };

    const onMove = (event: PointerEvent) => {
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
      y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
      schedule();
    };

    const onLeave = () => {
      x = 0;
      y = 0;
      schedule();
    };

    node.addEventListener("pointermove", onMove, { passive: true });
    node.addEventListener("pointerleave", onLeave);

    return () => {
      node.removeEventListener("pointermove", onMove);
      node.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={shell} className="login-shell mh-login login-scene">
      {children}
    </div>
  );
}
