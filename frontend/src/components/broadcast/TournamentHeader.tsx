import React from "react";
import { Radio, Trophy, Users, Layers } from "lucide-react";
import { AuctionState } from "../../types";
import { resolveMediaUrl } from "../../services/api";

interface Props {
  state: AuctionState;
  connected: boolean;
}

export const TournamentHeader: React.FC<Props> = ({ state, connected }) => {
  const { tournament, session, counts } = state;
  const logoUrl = resolveMediaUrl(tournament.logo);
  const isLive = session.status === "LIVE";

  return (
    <header className="relative z-20 flex items-center justify-between gap-2 xl:gap-4 px-3 xl:px-6 py-2 xl:py-3 bg-gradient-to-b from-[#030b20]/95 via-[#051335]/85 to-transparent border-b border-cyan-400/25 shrink-0">
      {/* Upper-left Tournament Logo */}
      <div className="flex items-center gap-2.5 shrink-0 max-w-[240px]">
        <div className="relative flex items-center justify-center w-10 h-10 xl:w-14 xl:h-14 rounded-full bg-gradient-to-br from-cyan-400/25 to-blue-600/30 border-2 border-cyan-400/70 shadow-neon-cyan overflow-hidden shrink-0">
          {logoUrl ? (
            <img
              src={logoUrl}
              alt={tournament.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <Trophy className="w-5 h-5 xl:w-7 xl:h-7 text-cyan-300" />
          )}
        </div>
        <div className="leading-tight hidden lg:block min-w-0">
          <div className="text-[10px] font-bold tracking-[0.2em] text-cyan-300 uppercase">
            OFFICIAL LIVE AUCTION
          </div>
          <div className="text-xs xl:text-sm font-semibold text-blue-100/90 truncate max-w-[170px]">
            {tournament.venue || tournament.location || "Broadcast Arena"}
          </div>
        </div>
      </div>

      {/* Center Tournament Title across the top */}
      <div className="flex-1 min-w-0 text-center px-1">
        <h1 className="font-display text-lg sm:text-xl lg:text-2xl xl:text-4xl font-bold uppercase tracking-[0.1em] text-white drop-shadow-[0_0_20px_rgba(0,229,255,0.55)] truncate">
          {tournament.name}
        </h1>
        <div className="flex items-center justify-center gap-2 mt-0.5">
          <span className="h-[1px] w-8 xl:w-12 bg-gradient-to-r from-transparent to-cyan-400/80" />
          <span className="font-broadcast text-[10px] xl:text-sm font-bold tracking-[0.22em] text-cyan-300 uppercase truncate">
            {tournament.season}
          </span>
          <span className="h-[1px] w-8 xl:w-12 bg-gradient-to-l from-transparent to-cyan-400/80" />
        </div>
      </div>

      {/* Top Right Live Status & Counters */}
      <div className="flex items-center gap-1.5 xl:gap-2.5 shrink-0 justify-end">
        <div
          className={`flex items-center gap-1 px-2 xl:px-3 py-1 xl:py-1.5 rounded-md border font-display text-[10px] xl:text-xs font-bold tracking-widest uppercase ${
            isLive
              ? "bg-red-600/25 border-red-500/80 text-red-300 shadow-[0_0_18px_rgba(239,68,68,0.45)]"
              : "bg-slate-800/80 border-slate-500/50 text-slate-300"
          }`}
        >
          <Radio className={`w-3 h-3 xl:w-3.5 xl:h-3.5 ${isLive ? "text-red-400 animate-pulse" : "text-slate-400"}`} />
          {session.status === "LIVE" ? "LIVE" : session.status.replace("_", " ")}
        </div>

        <div className="broadcast-panel px-2 xl:px-3 py-1 xl:py-1.5 rounded-md flex items-center gap-1.5">
          <Layers className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-cyan-400 hidden sm:block" />
          <div className="leading-none">
            <div className="text-[8px] xl:text-[9px] uppercase tracking-wider text-cyan-300/80">Round</div>
            <div className="font-display text-xs xl:text-sm font-bold text-white">R{session.current_round}</div>
          </div>
        </div>

        <div className="broadcast-panel px-2 xl:px-3 py-1 xl:py-1.5 rounded-md flex items-center gap-1.5">
          <Users className="w-3 h-3 xl:w-3.5 xl:h-3.5 text-cyan-400 hidden sm:block" />
          <div className="leading-none">
            <div className="text-[8px] xl:text-[9px] uppercase tracking-wider text-cyan-300/80">Player</div>
            <div className="font-display text-xs xl:text-sm font-bold text-white">
              {counts.current_player_index || 0}
              <span className="text-cyan-300/70">/{counts.total_players}</span>
            </div>
          </div>
        </div>

        <div className="broadcast-panel px-2 xl:px-3 py-1 xl:py-1.5 rounded-md leading-none text-right">
          <div className="text-[8px] xl:text-[9px] uppercase tracking-wider text-cyan-300/80">Left</div>
          <div className="font-display text-xs xl:text-sm font-bold text-emerald-300">
            {counts.remaining_count}
          </div>
        </div>

        {!connected && (
          <span
            title="Reconnecting live feed..."
            className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping shrink-0"
          />
        )}
      </div>
    </header>
  );
};
