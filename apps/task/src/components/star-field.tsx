"use client";

import { useEffect, useRef } from "react";

/** Nền trời đêm: sao lấp lánh và sao băng rơi chéo. Vẽ bằng canvas, nhẹ máy. */
export function StarField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    type Star = { x: number; y: number; r: number; c: string; a: number; tw: number; ph: number; glow: boolean };
    type Meteor = { x: number; y: number; vx: number; vy: number; len: number; life: number; max: number };
    let stars: Star[] = [];
    let meteors: Meteor[] = [];
    let w = 0, h = 0, dpr = 1, raf = 0, next = 0;
    const COLORS = ["255,255,255", "255,244,230", "255,214,170", "255,190,140", "205,220,255"];

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas!.clientWidth; h = canvas!.clientHeight;
      canvas!.width = w * dpr; canvas!.height = h * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round((w * h) / 2600);
      stars = Array.from({ length: n }, () => {
        const big = Math.random() < 0.05;
        return {
          x: Math.random() * w, y: Math.random() * h,
          r: big ? 1.4 + Math.random() * 1.4 : 0.3 + Math.random() * 0.9,
          c: COLORS[Math.random() < 0.6 ? 0 : 1 + Math.floor(Math.random() * 4)],
          a: 0.35 + Math.random() * 0.65,
          tw: 0.4 + Math.random() * 1.6, ph: Math.random() * Math.PI * 2, glow: big,
        };
      });
      if (still) draw(0);
    }

    function spawn() {
      // Sao băng xuất phát từ nửa trên, rơi chéo xuống trái
      const speed = 9 + Math.random() * 7;
      const ang = (Math.PI / 180) * (125 + Math.random() * 25);
      meteors.push({
        x: w * (0.25 + Math.random() * 0.85), y: -20 + Math.random() * h * 0.35,
        vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed,
        len: 120 + Math.random() * 160, life: 0, max: 50 + Math.random() * 40,
      });
    }

    function draw(t: number) {
      ctx!.clearRect(0, 0, w, h);
      for (const s of stars) {
        const a = still ? s.a : s.a * (0.55 + 0.45 * Math.sin(t / 1000 * s.tw + s.ph));
        if (s.glow) {
          const g = ctx!.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 5);
          g.addColorStop(0, `rgba(${s.c},${a * 0.5})`); g.addColorStop(1, `rgba(${s.c},0)`);
          ctx!.fillStyle = g; ctx!.beginPath(); ctx!.arc(s.x, s.y, s.r * 5, 0, 7); ctx!.fill();
        }
        ctx!.fillStyle = `rgba(${s.c},${a})`;
        ctx!.beginPath(); ctx!.arc(s.x, s.y, s.r, 0, 7); ctx!.fill();
      }
      if (still) return;
      if (t > next) { spawn(); if (Math.random() < 0.25) spawn(); next = t + 1400 + Math.random() * 2600; }
      meteors = meteors.filter((m) => m.life < m.max);
      for (const m of meteors) {
        m.life++; m.x += m.vx; m.y += m.vy;
        const fade = Math.min(1, m.life / 8) * (1 - m.life / m.max);
        const k = m.len / Math.hypot(m.vx, m.vy);
        const tx = m.x - m.vx * k, ty = m.y - m.vy * k;
        const g = ctx!.createLinearGradient(m.x, m.y, tx, ty);
        g.addColorStop(0, `rgba(255,250,240,${0.95 * fade})`);
        g.addColorStop(0.25, `rgba(255,214,170,${0.45 * fade})`);
        g.addColorStop(1, "rgba(255,214,170,0)");
        ctx!.strokeStyle = g; ctx!.lineWidth = 1.6; ctx!.lineCap = "round";
        ctx!.beginPath(); ctx!.moveTo(m.x, m.y); ctx!.lineTo(tx, ty); ctx!.stroke();
        ctx!.fillStyle = `rgba(255,255,255,${fade})`;
        ctx!.beginPath(); ctx!.arc(m.x, m.y, 1.6, 0, 7); ctx!.fill();
      }
      raf = requestAnimationFrame(draw);
    }

    resize();
    window.addEventListener("resize", resize);
    raf = requestAnimationFrame(draw);
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(draw); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
