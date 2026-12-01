import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";

interface Props {
  triggerKey: number;
  durationMs?: number;
}

const CONFETTI_COLORS = [
  "#fbbf24", // metallic gold
  "#fde68a", // champagne gold
  "#34d399", // emerald
  "#38bdf8", // sky blue
  "#f43f5e", // crimson ribbon
  "#a78bfa", // royal violet
  "#fb923c", // festive orange
  "#ffffff", // crisp sparkle white
];

interface Particle {
  id: number;
  originX: number;
  originY: number;
  dx: number;
  dy: number;
  rotate: number;
  width: number;
  height: number;
  color: string;
  delay: number;
  duration: number;
  shape: "ribbon" | "circle" | "spark";
}

function createBurstParticles(seed: number): Particle[] {
  const items: Particle[] = [];
  const count = 64;
  for (let i = 0; i < count; i++) {
    const s1 = Math.sin(seed * 91.7 + i * 17.3) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const s2 = Math.sin(seed * 37.1 + i * 43.9) * 28411.1234;
    const r2 = s2 - Math.floor(s2);
    const s3 = Math.sin(seed * 61.3 + i * 71.7) * 19531.9876;
    const r3 = s3 - Math.floor(s3);

    // Three festive bursts: left cannon, center cracker burst, right cannon
    const group = i % 3;
    const originX = group === 0 ? 18 : group === 1 ? 50 : 82;
    const originY = group === 1 ? 42 : 60;

    const angle =
      group === 0
        ? (-75 + r1 * 85) * (Math.PI / 180)
        : group === 2
        ? (-175 + r1 * 85) * (Math.PI / 180)
        : r1 * Math.PI * 2;

    const distance = 160 + r2 * 340;
    const dx = Math.cos(angle) * distance;
    const dy = Math.sin(angle) * distance + (group === 1 ? 90 : 120);

    const shape: Particle["shape"] =
      i % 5 === 0 ? "spark" : i % 3 === 0 ? "circle" : "ribbon";

    items.push({
      id: i,
      originX,
      originY,
      dx,
      dy,
      rotate: (r3 - 0.5) * 960,
      width: shape === "ribbon" ? 8 + r1 * 8 : shape === "spark" ? 10 : 7 + r2 * 5,
      height: shape === "ribbon" ? 16 + r2 * 14 : shape === "spark" ? 10 : 7 + r2 * 5,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      delay: r3 * 0.28,
      duration: 1.55 + r2 * 0.95,
      shape,
    });
  }
  return items;
}

/**
 * Festive confetti, ribbons, and golden firework sparkle burst.
 * Always pointer-events-none so it never blocks operator controls.
 * Only renders when triggerKey > 0 and auto-clears cleanly after durationMs.
 */
export const CelebrationBurst: React.FC<Props> = ({ triggerKey, durationMs = 4200 }) => {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!triggerKey) return;
    setActive(true);
    const timer = window.setTimeout(() => setActive(false), durationMs);
    return () => window.clearTimeout(timer);
  }, [triggerKey, durationMs]);

  const particles = useMemo(
    () => (triggerKey ? createBurstParticles(triggerKey) : []),
    [triggerKey]
  );

  if (!active || !triggerKey) return null;

  return (
    <div
      key={`celebration-${triggerKey}`}
      data-testid="sold-celebration-burst"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none"
    >
      {/* Festive radial golden cracker shockwave rings */}
      {[18, 50, 82].map((cx, idx) => (
        <motion.div
          key={`ring-${idx}`}
          initial={{ scale: 0.1, opacity: 0.95 }}
          animate={{ scale: 2.6, opacity: 0 }}
          transition={{ duration: 0.95, delay: idx * 0.1, ease: "easeOut" }}
          style={{
            left: `${cx}%`,
            top: idx === 1 ? "42%" : "58%",
            width: 150,
            height: 150,
            marginLeft: -75,
            marginTop: -75,
          }}
          className="absolute rounded-full border-[3px] border-amber-300/90 shadow-[0_0_32px_rgba(251,191,36,0.75)]"
        />
      ))}

      {/* Confetti ribbons, dots, and sparkles */}
      {particles.map((p) => (
        <motion.div
          key={p.id}
          initial={{
            left: `${p.originX}%`,
            top: `${p.originY}%`,
            x: 0,
            y: 0,
            scale: 0.25,
            rotate: 0,
            opacity: 1,
          }}
          animate={{
            x: p.dx,
            y: p.dy,
            scale: [0.35, 1.15, 0.95, 0.65],
            rotate: p.rotate,
            opacity: [1, 1, 0.9, 0],
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            ease: [0.16, 0.84, 0.36, 1],
          }}
          style={{
            width: p.width,
            height: p.height,
            backgroundColor: p.color,
            borderRadius: p.shape === "circle" ? "9999px" : p.shape === "spark" ? "2px" : "3px",
            boxShadow: `0 0 8px ${p.color}88`,
          }}
          className="absolute"
        />
      ))}
    </div>
  );
};
