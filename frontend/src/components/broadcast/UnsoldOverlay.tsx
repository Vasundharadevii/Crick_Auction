import React from "react";
import { motion } from "framer-motion";
import { XCircle } from "lucide-react";
import { formatCurrency, resolveMediaUrl } from "../../services/api";

interface Props {
  payload: Record<string, any>;
  currencySymbol: string;
}

export const UnsoldOverlay: React.FC<Props> = ({ payload, currencySymbol }) => {
  const player = payload?.player;
  if (!player) return null;
  const playerPhoto = resolveMediaUrl(player.photo);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020817]/80 backdrop-blur-md p-6"
    >
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.88, opacity: 0 }}
        transition={{ type: "spring", stiffness: 250, damping: 22 }}
        className="broadcast-panel rounded-3xl p-8 md:p-10 max-w-xl w-full text-center border-red-500/60 shadow-[0_0_50px_rgba(239,68,68,0.3)]"
      >
        <div className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-red-500/20 border border-red-400/50 text-red-300 font-display text-sm font-bold uppercase tracking-[0.28em]">
          <XCircle className="w-4 h-4" /> ROUND {payload.round || 1} STATUS
        </div>

        <div className="mt-4 font-display text-6xl font-black uppercase tracking-[0.18em] text-red-400 drop-shadow-[0_0_24px_rgba(239,68,68,0.6)]">
          UNSOLD
        </div>

        <div className="mt-6 flex items-center justify-center gap-5 bg-[#071535]/85 border border-red-400/25 rounded-2xl p-4 text-left">
          <div className="w-20 h-24 rounded-xl overflow-hidden bg-[#040c22] border border-red-400/35 shrink-0">
            {playerPhoto ? (
              <img
                src={playerPhoto}
                alt={player.full_name}
                className="w-full h-full object-cover object-top grayscale-[35%]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center font-display text-2xl font-bold text-slate-400">
                {player.full_name?.[0]}
              </div>
            )}
          </div>
          <div>
            <div className="font-display text-2xl font-bold uppercase text-white">
              {player.full_name}
            </div>
            <div className="text-xs uppercase tracking-widest text-blue-200/80 mt-0.5">
              {player.player_code} • {player.role_display} • {player.category_name}
            </div>
            <div className="text-sm text-slate-300 mt-1.5">
              Base Price:{" "}
              <span className="font-bold text-cyan-300">
                {formatCurrency(player.base_price, currencySymbol)}
              </span>
            </div>
          </div>
        </div>

        <p className="mt-4 text-xs text-blue-200/70">
          Saved to unsold pool — eligible for accelerated re-auction if enabled.
        </p>
      </motion.div>
    </motion.div>
  );
};
