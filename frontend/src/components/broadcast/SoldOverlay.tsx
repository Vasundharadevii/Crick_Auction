import React from "react";
import { motion } from "framer-motion";
import { Sparkles, Trophy } from "lucide-react";
import { formatCurrency, resolveMediaUrl } from "../../services/api";

interface Props {
  payload: Record<string, any>;
  currencySymbol: string;
}

export const SoldOverlay: React.FC<Props> = ({ payload, currencySymbol }) => {
  const player = payload?.player;
  const team = payload?.team;
  const finalPrice = payload?.final_price || 0;
  if (!player || !team) return null;

  const playerPhoto = resolveMediaUrl(player.photo);
  const teamLogo = resolveMediaUrl(team.logo);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020817]/82 backdrop-blur-md p-6"
    >
      {/* Golden Stadium Light Burst */}
      <div className="pointer-events-none absolute w-[760px] h-[760px] rounded-full bg-gradient-radial from-amber-400/30 via-cyan-500/15 to-transparent blur-3xl animate-pulse" />

      <motion.div
        initial={{ scale: 0.72, y: 30, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.85, opacity: 0 }}
        transition={{ type: "spring", stiffness: 240, damping: 20 }}
        className="relative broadcast-panel-gold rounded-3xl p-8 md:p-10 max-w-3xl w-full text-center overflow-hidden"
      >
        <div className="flex items-center justify-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-[0.38em]">
          <Sparkles className="w-4 h-4" /> HAMMER DOWN — OFFICIAL SALE <Sparkles className="w-4 h-4" />
        </div>

        {/* Giant SOLD Stamp */}
        <motion.div
          initial={{ scale: 1.8, rotate: -10, opacity: 0 }}
          animate={{ scale: 1, rotate: -3, opacity: 1 }}
          transition={{ delay: 0.12, type: "spring", stiffness: 280, damping: 18 }}
          className="inline-block mt-3 px-10 py-2 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-[#0b1120] font-display text-5xl md:text-7xl font-black tracking-[0.18em] uppercase shadow-neon-gold"
        >
          SOLD!
        </motion.div>

        {/* Player + Winning Team Showcase */}
        <div className="mt-7 grid grid-cols-1 md:grid-cols-3 items-center gap-6">
          <div className="flex flex-col items-center">
            <div className="w-32 h-36 rounded-2xl border-2 border-amber-300/70 overflow-hidden bg-[#06122e] shadow-neon-gold">
              {playerPhoto ? (
                <img
                  src={playerPhoto}
                  alt={player.full_name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center font-display text-4xl font-bold text-amber-300">
                  {player.full_name?.[0]}
                </div>
              )}
            </div>
            <div className="mt-2.5 font-display text-xl font-bold uppercase text-white">
              {player.full_name}
            </div>
            <div className="text-xs uppercase tracking-widest text-amber-200/80">
              {player.role_display} • {player.player_code}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center">
            <div className="text-xs uppercase tracking-[0.25em] text-amber-200/80 font-bold">
              FINAL PRICE
            </div>
            <div className="font-display text-4xl md:text-5xl font-black text-amber-300 mt-1 drop-shadow-[0_0_25px_rgba(250,204,21,0.7)]">
              {formatCurrency(finalPrice, currencySymbol)}
            </div>
            <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/40 text-xs font-semibold text-amber-200">
              <Trophy className="w-3.5 h-3.5" /> Acquired by
            </div>
          </div>

          <div className="flex flex-col items-center">
            <div className="w-32 h-32 rounded-full border-2 border-amber-300/80 bg-[#06122e] p-2 shadow-neon-gold flex items-center justify-center overflow-hidden">
              {teamLogo ? (
                <img src={teamLogo} alt={team.name} className="w-full h-full object-contain" />
              ) : (
                <span className="font-display text-3xl font-bold text-amber-300">
                  {team.short_name}
                </span>
              )}
            </div>
            <div className="mt-2.5 font-display text-xl font-bold uppercase text-white">
              {team.name}
            </div>
            <div className="text-xs text-emerald-300 font-semibold">
              Purse Left: {formatCurrency(team.remaining_purse, currencySymbol)}
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
