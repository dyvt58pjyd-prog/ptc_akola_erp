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
      magnetize(event.clientX, event.clientY);
      schedule();
    };

    // Buttons marked `data-magnetic` lean towards the pointer, a few pixels at
    // most, and are let go the moment it leaves their neighbourhood.
    const magnetize = (pointerX: number, pointerY: number) => {
      for (const target of node.querySelectorAll<HTMLElement>("[data-magnetic]")) {
        const box = target.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        const dx = pointerX - (box.left + box.width / 2);
        const dy = pointerY - (box.top + box.height / 2);
        const near = Math.abs(dx) < box.width * 0.9 && Math.abs(dy) < box.height * 2.2;
        target.style.transform = near
          ? `translate3d(${(dx / box.width) * 7}px, ${(dy / box.height) * 5}px, 0)`
          : "";
      }
    };

    const onLeave = () => {
      x = 0;
      y = 0;
      for (const target of node.querySelectorAll<HTMLElement>("[data-magnetic]")) {
        target.style.transform = "";
      }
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
