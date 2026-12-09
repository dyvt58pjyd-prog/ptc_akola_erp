"use client";

import { useEffect } from "react";

/**
 * Small pointer response for marked cards anywhere in the portal.
 *
 * Any element with `data-tilt` leans a few degrees towards the pointer while it
 * is under it, and returns to flat when the pointer leaves. It runs once on
 * mount, does nothing on touch devices, and does nothing at all when the reader
 * asks for reduced motion.
 */
export default function MotionLayer() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-tilt]"));
    const teardown: (() => void)[] = [];

    for (const card of cards) {
      let frame = 0;
      let turnX = 0;
      let turnY = 0;

      const paint = () => {
        frame = 0;
        card.style.transform = `perspective(700px) rotateX(${turnY.toFixed(2)}deg) rotateY(${turnX.toFixed(2)}deg) translateY(-2px)`;
      };

      const schedule = () => {
        if (!frame) frame = requestAnimationFrame(paint);
      };

      const onMove = (event: PointerEvent) => {
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        turnX = ((event.clientX - rect.left) / rect.width - 0.5) * 7;
        turnY = -((event.clientY - rect.top) / rect.height - 0.5) * 7;
        schedule();
      };

      const onLeave = () => {
        turnX = 0;
        turnY = 0;
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        card.style.transform = "";
      };

      card.addEventListener("pointermove", onMove, { passive: true });
      card.addEventListener("pointerleave", onLeave);
      teardown.push(() => {
        card.removeEventListener("pointermove", onMove);
        card.removeEventListener("pointerleave", onLeave);
        if (frame) cancelAnimationFrame(frame);
        card.style.transform = "";
      });
    }

    return () => teardown.forEach((fn) => fn());
  }, []);

  return null;
}
