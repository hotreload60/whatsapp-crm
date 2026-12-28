'use client';

// A quiet field of dots drawn as a real 3D plane (perspective projection)
// with a slow wave through it. Decorative. It only runs while it is on
// screen, and shows one still frame for visitors who prefer less motion.

import { useEffect, useRef } from 'react';

import { useReducedMotion } from './reveal';

const COLS = 90;
const ROWS = 26;

export function DotField({ className = '', color = '10, 127, 90', strength = 0.55 }: { className?: string; color?: string; strength?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    let w = 0;
    let h = 0;
    let raf = 0;
    let onScreen = false;

    const draw = (time: number) => {
      const t = time / 1000;
      ctx.clearRect(0, 0, w, h);
      const horizon = h * 0.05;
      for (let r = 0; r < ROWS; r++) {
        // Rows are evenly spaced in depth; the projection packs the far ones together.
        const k = r / (ROWS - 1);
        const z = 1 + k * 3;
        const scale = 1 / z;
        const size = Math.max(1, 3.4 * scale);
        // Fades out towards the viewer and the horizon. One fill per row keeps this cheap.
        ctx.fillStyle = `rgba(${color}, ${strength * Math.pow(scale, 0.7) * Math.min(1, k * 5) * Math.min(1, (1 - k) * 3) * 0.8})`;
        for (let c = 0; c < COLS; c++) {
          const x = (c / (COLS - 1) - 0.5) * 4.2;
          const px = w / 2 + x * w * scale * 0.92;
          if (px < -4 || px > w + 4) continue;
          const lift = Math.sin(x * 2.6 + t * 0.55 + r * 0.28) * 0.1 + Math.cos(r * 0.42 - t * 0.4) * 0.07;
          ctx.fillRect(px, horizon + (h - horizon) * (scale * 1.02 + lift * scale), size, size);
        }
      }
    };
    let last = 0;
    const loop = (time: number) => {
      if (time - last > 32) {
        last = time;
        draw(time);
      }
      raf = requestAnimationFrame(loop);
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      if (onScreen && !reduce && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(0);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      sync();
    });
    io.observe(canvas);
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [reduce, color, strength]);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none absolute ${className}`} />;
}
