import React from "react";
import {
  Play,
  SkipForward,
  Plus,
  Minus,
  Timer,
  Pause,
  RotateCcw,
  CheckCircle2,
  XCircle,
  FastForward,
  RefreshCw,
  Undo2,
  Power,
  Monitor,
  Maximize2,
} from "lucide-react";
import { AuctionState } from "../../types";

interface Props {
  state: AuctionState;
  busy: boolean;
  onStartAuction: () => void;
  onNextPlayer: () => void;
  onAdjustBid: (dir: "UP" | "DOWN") => void;
  onTimer: (action: "start" | "pause" | "reset") => void;
  onSold: () => void;
  onUnsold: () => void;
  onSkip: () => void;
  onReauctionAll: () => void;
  onUndo: () => void;
  onEndAuction: () => void;
  onOpenDisplay: (fullscreen: boolean) => void;
}

export const OperatorControlsBar: React.FC<Props> = ({
  state,
  busy,
  onStartAuction,
  onNextPlayer,
  onAdjustBid,
  onTimer,
  onSold,
  onUnsold,
  onSkip,
  onReauctionAll,
  onUndo,
  onEndAuction,
  onOpenDisplay,
}) => {
  const hasPlayer = Boolean(state.current_player);
  const hasBidder = Boolean(state.highest_bidder);
  const isLive = state.session.status === "LIVE";
  const timerRunning = state.session.timer_running;

  return (
    <div className="glass-card rounded-2xl p-3 border-cyan-400/30 flex flex-wrap items-center justify-between gap-2">
      {/* Auction Flow Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {!isLive && (
          <button
            disabled={busy}
            onClick={onStartAuction}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-lg transition disabled:opacity-40"
          >
            <Play className="w-4 h-4" /> Start Auction
          </button>
        )}

        <button
          disabled={busy}
          onClick={onNextPlayer}
          className="px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-neon-cyan transition disabled:opacity-40"
        >
          <SkipForward className="w-4 h-4" /> Next Player
        </button>

        {/* Bid +/- Adjustments */}
        <div className="flex items-center rounded-xl overflow-hidden border border-cyan-400/35">
          <button
            disabled={busy || !hasBidder}
            onClick={() => onAdjustBid("DOWN")}
            className="px-3 py-2.5 bg-[#081a42] hover:bg-blue-800/80 text-white font-display text-xs font-bold flex items-center gap-1 transition disabled:opacity-40"
          >
            <Minus className="w-3.5 h-3.5" /> Bid −
          </button>
          <button
            disabled={busy || !hasBidder}
            onClick={() => onAdjustBid("UP")}
            className="px-3 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-display text-xs font-bold flex items-center gap-1 transition disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" /> Bid +
          </button>
        </div>

        {/* Timer Controls */}
        <div className="flex items-center rounded-xl overflow-hidden border border-blue-400/30 bg-[#061433]">
          {timerRunning ? (
            <button
              disabled={busy}
              onClick={() => onTimer("pause")}
              className="px-3 py-2.5 hover:bg-amber-500/20 text-amber-300 font-display text-xs font-bold flex items-center gap-1 transition"
            >
              <Pause className="w-3.5 h-3.5" /> Pause
            </button>
          ) : (
            <button
              disabled={busy}
              onClick={() => onTimer("start")}
              className="px-3 py-2.5 hover:bg-emerald-500/20 text-emerald-300 font-display text-xs font-bold flex items-center gap-1 transition"
            >
              <Timer className="w-3.5 h-3.5" /> Timer
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => onTimer("reset")}
            title="Reset Timer"
            className="px-2.5 py-2.5 border-l border-blue-400/20 hover:bg-white/10 text-blue-200 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Hammer / Resolution Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          disabled={busy || !hasPlayer || !hasBidder}
          onClick={onSold}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-display text-sm font-black uppercase tracking-widest flex items-center gap-1.5 shadow-neon-gold transition disabled:opacity-35"
        >
          <CheckCircle2 className="w-4 h-4" /> SOLD
        </button>

        <button
          disabled={busy || !hasPlayer}
          onClick={onUnsold}
          className="px-4 py-2.5 rounded-xl bg-red-600/85 hover:bg-red-500 text-white font-display text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition disabled:opacity-35"
        >
          <XCircle className="w-4 h-4" /> Unsold
        </button>

        <button
          disabled={busy || !hasPlayer}
          onClick={onSkip}
          className="px-3 py-2.5 rounded-xl bg-slate-700/80 hover:bg-slate-600 text-slate-100 font-display text-xs font-bold uppercase flex items-center gap-1 transition disabled:opacity-35"
        >
          <FastForward className="w-3.5 h-3.5" /> Skip
        </button>

        <button
          disabled={busy || state.counts.unsold_count === 0}
          onClick={onReauctionAll}
          className="px-3 py-2.5 rounded-xl bg-indigo-600/80 hover:bg-indigo-500 text-white font-display text-xs font-bold uppercase flex items-center gap-1 transition disabled:opacity-35"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Re-Auction ({state.counts.unsold_count})
        </button>

        <button
          disabled={busy}
          onClick={onUndo}
          className="px-3 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 font-display text-xs font-bold uppercase flex items-center gap-1 transition disabled:opacity-35"
        >
          <Undo2 className="w-3.5 h-3.5" /> Undo
        </button>
      </div>

      {/* Display & End Auction */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => onOpenDisplay(false)}
          className="px-3 py-2.5 rounded-xl bg-blue-500/20 hover:bg-blue-500/35 border border-cyan-400/40 text-cyan-200 font-display text-xs font-bold uppercase flex items-center gap-1.5 transition"
        >
          <Monitor className="w-4 h-4" /> Open Display
        </button>
        <button
          onClick={() => onOpenDisplay(true)}
          title="Open Live LED Display in Fullscreen Mode"
          className="px-3 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200 font-display text-xs font-bold uppercase flex items-center gap-1 transition"
        >
          <Maximize2 className="w-3.5 h-3.5" /> Fullscreen
        </button>
        <button
          disabled={busy || state.session.status === "COMPLETED"}
          onClick={onEndAuction}
          className="px-3 py-2.5 rounded-xl bg-red-950/80 hover:bg-red-800 border border-red-500/40 text-red-200 font-display text-xs font-bold uppercase flex items-center gap-1 transition disabled:opacity-35"
        >
          <Power className="w-3.5 h-3.5" /> End
        </button>
      </div>
    </div>
  );
};
