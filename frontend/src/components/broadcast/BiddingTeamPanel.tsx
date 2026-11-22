import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Gavel, ShieldCheck, Wallet, Users, TrendingUp } from "lucide-react";
import { TeamAuctionState } from "../../types";
import { formatCurrency, resolveMediaUrl } from "../../services/api";
import { AuctionTimer } from "./AuctionTimer";

interface Props {
  highestBidder: TeamAuctionState | null;
  currentBid: number;
  basePrice: number;
  currencySymbol: string;
  timerSeconds: number;
  maxTimerSeconds: number;
  timerRunning: boolean;
}

export const BiddingTeamPanel: React.FC<Props> = ({
  highestBidder,
  currentBid,
  basePrice,
  currencySymbol,
  timerSeconds,
  maxTimerSeconds,
  timerRunning,
}) => {
  const logoUrl = resolveMediaUrl(highestBidder?.logo);

  return (
    <div className="broadcast-panel rounded-2xl p-3 xl:p-5 flex flex-col justify-between h-full relative overflow-hidden">
      <div className="absolute right-0 top-5 bottom-5 w-1 bg-gradient-to-b from-cyan-400 via-blue-500 to-cyan-400 rounded-l-full shadow-[0_0_15px_#00e5ff]" />

      <div className="flex items-center justify-between gap-2 pb-2 border-b border-cyan-400/20 shrink-0">
        <div className="min-w-0">
          <div className="text-[10px] xl:text-[11px] font-bold tracking-[0.18em] text-cyan-300 uppercase truncate">
            BIDDING TEAM
          </div>
          <div className="text-[10px] xl:text-[11px] text-blue-200/75 truncate">
            {highestBidder ? "Leading Franchise" : "Open Floor"}
          </div>
        </div>
        <AuctionTimer
          seconds={timerSeconds}
          maxSeconds={maxTimerSeconds}
          running={timerRunning}
          compact
        />
      </div>

      <div className="flex-1 flex flex-col justify-center py-2 min-h-0">
        <AnimatePresence mode="wait">
          {highestBidder ? (
            <motion.div
              key={highestBidder.team_id}
              initial={{ opacity: 0, scale: 0.88, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: -12 }}
              transition={{ duration: 0.35, type: "spring", stiffness: 260, damping: 22 }}
              className="flex flex-col items-center text-center"
            >
              <div
                className="w-16 h-16 xl:w-28 xl:h-28 rounded-full p-1 border-2 shadow-neon-cyan flex items-center justify-center bg-[#061434] overflow-hidden"
                style={{ borderColor: highestBidder.primary_color || "#00e5ff" }}
              >
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt={highestBidder.team_name}
                    className="w-full h-full object-contain rounded-full"
                  />
                ) : (
                  <span className="font-display text-2xl xl:text-3xl font-bold text-cyan-300">
                    {highestBidder.short_name}
                  </span>
                )}
              </div>

              <div className="mt-2 font-display text-base xl:text-2xl font-bold uppercase tracking-wide text-white leading-tight line-clamp-2">
                {highestBidder.team_name}
              </div>

              <div className="mt-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/50 text-[10px] xl:text-xs font-bold uppercase tracking-wider text-cyan-200">
                <ShieldCheck className="w-3 h-3 text-cyan-300 shrink-0" />
                {formatCurrency(currentBid, currencySymbol)}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="waiting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center justify-center text-center py-4"
            >
              <div className="w-16 h-16 xl:w-20 xl:h-20 rounded-full bg-blue-500/15 border-2 border-dashed border-cyan-400/50 flex items-center justify-center mb-3 animate-pulse">
                <Gavel className="w-7 h-7 xl:w-9 xl:h-9 text-cyan-300" />
              </div>
              <div className="font-display text-base xl:text-xl font-bold uppercase tracking-[0.14em] text-cyan-200">
                WAITING FOR FIRST BID
              </div>
              <div className="text-[11px] text-blue-200/75 mt-1">
                Base:{" "}
                <span className="font-bold text-white">
                  {formatCurrency(basePrice, currencySymbol)}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {highestBidder && (
        <div className="pt-2 border-t border-cyan-400/20 space-y-1.5 text-xs shrink-0">
          <div className="grid grid-cols-2 gap-1.5">
            <div className="bg-[#081a42]/80 border border-cyan-400/15 rounded-lg px-2 py-1">
              <div className="text-[9px] uppercase tracking-wider text-blue-300/80 flex items-center gap-1">
                <Wallet className="w-2.5 h-2.5 text-cyan-400" /> Purse
              </div>
              <div className="font-display text-xs xl:text-sm font-bold text-white truncate">
                {formatCurrency(highestBidder.total_purse, currencySymbol)}
              </div>
            </div>
            <div className="bg-[#081a42]/80 border border-cyan-400/15 rounded-lg px-2 py-1">
              <div className="text-[9px] uppercase tracking-wider text-blue-300/80">Spent</div>
              <div className="font-display text-xs xl:text-sm font-bold text-amber-300 truncate">
                {formatCurrency(highestBidder.amount_spent, currencySymbol)}
              </div>
            </div>
            <div className="bg-[#081a42]/80 border border-cyan-400/15 rounded-lg px-2 py-1">
              <div className="text-[9px] uppercase tracking-wider text-blue-300/80">Remaining</div>
              <div className="font-display text-xs xl:text-sm font-bold text-emerald-300 truncate">
                {formatCurrency(highestBidder.remaining_purse, currencySymbol)}
              </div>
            </div>
            <div className="bg-[#081a42]/80 border border-cyan-400/15 rounded-lg px-2 py-1">
              <div className="text-[9px] uppercase tracking-wider text-blue-300/80 flex items-center gap-1">
                <Users className="w-2.5 h-2.5 text-cyan-400" /> Players
              </div>
              <div className="font-display text-xs xl:text-sm font-bold text-white truncate">
                {highestBidder.players_purchased}/{highestBidder.squad_size}
              </div>
            </div>
          </div>

          <div className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-blue-600/30 via-cyan-500/25 to-blue-600/30 border border-cyan-400/55 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 text-[9px] xl:text-[10px] font-bold uppercase tracking-wider text-cyan-200 truncate">
              <TrendingUp className="w-3 h-3 text-cyan-300 shrink-0" />
              Max Bid
            </div>
            <div className="font-display text-sm xl:text-base font-bold text-cyan-300 shrink-0">
              {formatCurrency(highestBidder.max_bid_allowed, currencySymbol)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
