"use client";

import { useEffect, useRef } from "react";

type Star = { x: number; y: number; z: number; r: number; phase: number };

/**
 * A slow drift of small navy points behind the sign-in card.
 *
 * Depth is faked by giving each point a z value: nearer points are larger,
 * darker and faster. The canvas is sized to its parent and to the device pixel
 * ratio, stops when the tab is hidden, and paints a single still frame when the
 * reader asks for reduced motion.
 */
export default function StarField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stars: Star[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let startedAt = performance.now();

    const seed = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(90, Math.max(26, (width * height) / 16000)));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        z: 0.25 + Math.random() * 0.75,
        r: 0.5 + Math.random() * 1.6,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const draw = (now: number) => {
      const seconds = (now - startedAt) / 1000;
      ctx.clearRect(0, 0, width, height);
      for (const star of stars) {
        const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(seconds * 0.6 + star.phase));
        const alpha = Math.min(0.55, 0.12 + star.z * 0.4) * twinkle;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r * star.z + 0.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(11, 37, 69, ${alpha.toFixed(3)})`;
        ctx.fill();

        if (!reduced) {
          star.y -= star.z * 0.18;
          star.x += Math.sin(seconds * 0.35 + star.phase) * 0.08 * star.z;
          if (star.y < -4) {
            star.y = height + 4;
            star.x = Math.random() * width;
          }
          if (star.x < -4) star.x = width + 4;
          if (star.x > width + 4) star.x = -4;
        }
      }
      if (!reduced) frame = requestAnimationFrame(draw);
    };

    seed();
    frame = requestAnimationFrame((now) => {
      startedAt = now;
      draw(now);
    });

    const onResize = () => {
      seed();
      if (reduced) draw(performance.now());
    };
    const onVisibility = () => {
      if (reduced) return;
      cancelAnimationFrame(frame);
      if (!document.hidden) {
        frame = requestAnimationFrame((now) => {
          startedAt = now;
          draw(now);
        });
      }
    };

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} className="login-stars" aria-hidden="true" />;
}
