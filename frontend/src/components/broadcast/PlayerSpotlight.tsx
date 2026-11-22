import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles, UserCheck } from "lucide-react";
import { AuctionPlayerSnapshot } from "../../types";
import { resolveMediaUrl } from "../../services/api";

interface Props {
  player: AuctionPlayerSnapshot | null;
  tournamentName: string;
}

export const PlayerSpotlight: React.FC<Props> = ({ player, tournamentName }) => {
  const photoUrl = resolveMediaUrl(player?.photo);

  return (
    <div className="relative flex flex-col items-center justify-end h-full w-full select-none">
      <div className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-[380px] h-[420px] bg-gradient-to-b from-cyan-400/20 via-blue-500/10 to-transparent blur-2xl rounded-full" />

      <div className="relative z-10 flex flex-col items-center justify-end w-full flex-1 pb-2 xl:pb-4 min-h-0">
        <AnimatePresence mode="wait">
          {player ? (
            <motion.div
              key={player.id}
              initial={{ opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.94 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex flex-col items-center justify-end w-full h-full min-h-0"
            >
              <div className="pointer-events-none absolute bottom-10 w-52 h-52 xl:w-72 xl:h-72 rounded-full border border-cyan-400/30 shadow-[0_0_80px_rgba(0,229,255,0.28)] animate-pulse-glow" />
              <div className="pointer-events-none absolute bottom-12 w-44 h-44 xl:w-64 xl:h-64 rounded-full border border-dashed border-cyan-300/35 animate-spin-slow" />

              <div className="relative z-10 h-[36vh] max-h-[340px] min-h-[160px] aspect-[5/6] flex items-end justify-center">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={player.full_name}
                    className="w-full h-full object-cover object-top rounded-t-[130px] rounded-b-3xl border-2 border-cyan-300/45 shadow-[0_0_45px_rgba(0,229,255,0.35)] player-portrait-mask"
                  />
                ) : (
                  <div className="w-44 h-44 xl:w-56 xl:h-56 rounded-full bg-gradient-to-b from-blue-800/80 to-slate-950/90 border-2 border-cyan-400/60 flex items-center justify-center shadow-neon-cyan">
                    <span className="font-display text-5xl xl:text-6xl font-bold text-cyan-200">
                      {player.full_name
                        .split(" ")
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join("")}
                    </span>
                  </div>
                )}
              </div>

              {/* Illuminated Circular Holographic Platform beneath the player */}
              <div className="relative -mt-5 w-[260px] lg:w-[340px] xl:w-[410px] h-14 xl:h-16 flex items-center justify-center shrink-0">
                <div className="absolute inset-x-0 bottom-0 h-11 xl:h-14 rounded-[100%] bg-gradient-to-r from-blue-600/20 via-cyan-400/45 to-blue-600/20 border-2 border-cyan-300/80 shadow-[0_0_45px_rgba(0,229,255,0.65),inset_0_0_20px_rgba(0,229,255,0.45)]" />
                <div className="absolute inset-x-6 bottom-1.5 h-7 xl:h-9 rounded-[100%] border border-cyan-200/70 bg-cyan-400/15" />

                <div className="relative z-20 -mt-4 px-5 xl:px-7 py-1.5 xl:py-2 rounded-full bg-gradient-to-r from-[#04102b] via-[#0b2760] to-[#04102b] border border-cyan-300/80 shadow-[0_0_25px_rgba(0,229,255,0.5)] text-center max-w-full">
                  <div className="font-display text-base lg:text-xl xl:text-2xl font-bold uppercase tracking-[0.1em] text-white truncate">
                    {player.full_name}
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-[9px] xl:text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-300">
                    <span>{player.player_code}</span>
                    <span>•</span>
                    <span>{player.role_display}</span>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="standby"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center text-center px-6 py-10"
            >
              <div className="w-28 h-28 rounded-full bg-cyan-500/15 border-2 border-cyan-400/60 flex items-center justify-center shadow-neon-cyan mb-5 animate-pulse-glow">
                <Sparkles className="w-12 h-12 text-cyan-300" />
              </div>
              <h2 className="font-display text-3xl md:text-4xl font-bold uppercase tracking-[0.14em] text-white drop-shadow-[0_0_20px_rgba(0,229,255,0.4)]">
                {tournamentName}
              </h2>
              <p className="font-broadcast text-lg tracking-[0.2em] uppercase text-cyan-300 mt-2 flex items-center gap-2">
                <UserCheck className="w-5 h-5" /> Preparing Next Player on Stage
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
