import React from "react";
import { Clock } from "lucide-react";

interface Props {
  seconds: number;
  maxSeconds: number;
  running: boolean;
  compact?: boolean;
}

export const AuctionTimer: React.FC<Props> = ({ seconds, maxSeconds, running, compact }) => {
  const safeMax = Math.max(1, maxSeconds || 30);
  const ratio = Math.max(0, Math.min(1, seconds / safeMax));
  const isUrgent = seconds <= 5 && running;
  const radius = compact ? 22 : 28;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div className="flex items-center gap-2.5">
      <div className={`relative flex items-center justify-center ${compact ? "w-14 h-14" : "w-16 h-16"}`}>
        <svg className="w-full h-full -rotate-90" viewBox="0 0 68 68">
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="rgba(4,14,38,0.85)"
            stroke="rgba(56,189,248,0.2)"
            strokeWidth="5"
          />
          <circle
            cx="34"
            cy="34"
            r={radius}
            fill="none"
            stroke={isUrgent ? "#ef4444" : running ? "#00e5ff" : "#64748b"}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-300"
          />
        </svg>
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center font-display font-bold ${
            isUrgent ? "text-red-400 animate-pulse" : "text-white"
          }`}
        >
          <span className={compact ? "text-base" : "text-xl leading-none"}>{seconds}</span>
          <span className="text-[8px] uppercase tracking-widest text-cyan-300/80">SEC</span>
        </div>
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-cyan-300">
            <Clock className="w-3 h-3" /> Bid Clock
          </div>
          <div className={`text-xs font-semibold ${running ? "text-emerald-300" : "text-slate-400"}`}>
            {running ? "RUNNING" : "PAUSED"}
          </div>
        </div>
      )}
    </div>
  );
};
