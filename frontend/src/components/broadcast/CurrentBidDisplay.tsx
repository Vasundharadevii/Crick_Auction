import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { formatCurrency } from "../../services/api";

interface Props {
  currentBid: number;
  basePrice: number;
  latestIncrement: number;
  currencySymbol: string;
  hasBidder: boolean;
}

export const CurrentBidDisplay: React.FC<Props> = ({
  currentBid,
  basePrice,
  latestIncrement,
  currencySymbol,
  hasBidder,
}) => {
  const displayAmount = hasBidder && currentBid > 0 ? currentBid : basePrice;

  return (
    <div className="relative z-20 flex flex-col items-center justify-center w-full">
      <div className="broadcast-panel rounded-2xl px-4 xl:px-8 py-2 xl:py-3 border-cyan-400/60 shadow-neon-cyan flex items-center gap-4 xl:gap-10 max-w-full">
        <div className="text-left border-r border-cyan-400/25 pr-4 xl:pr-6 hidden md:block shrink-0">
          <div className="text-[9px] xl:text-[10px] font-bold uppercase tracking-[0.2em] text-blue-300/80">
            Base Price
          </div>
          <div className="font-display text-base xl:text-2xl font-bold text-blue-100">
            {formatCurrency(basePrice, currencySymbol)}
          </div>
        </div>

        <div className="text-center min-w-[140px] xl:min-w-[260px]">
          <div className="text-[9px] xl:text-[11px] font-bold uppercase tracking-[0.24em] text-cyan-300">
            {hasBidder ? "CURRENT BID" : "OPENING BASE PRICE"}
          </div>
          <AnimatePresence mode="popLayout">
            <motion.div
              key={displayAmount}
              initial={{ scale: 1.24, color: "#fef08a" }}
              animate={{ scale: 1, color: "#ffffff" }}
              transition={{ duration: 0.35, type: "spring", stiffness: 320, damping: 20 }}
              className="font-display text-3xl lg:text-4xl xl:text-6xl font-bold tracking-tight leading-none mt-0.5 drop-shadow-[0_0_24px_rgba(0,229,255,0.65)]"
            >
              {formatCurrency(displayAmount, currencySymbol)}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="text-right border-l border-cyan-400/25 pl-4 xl:pl-6 hidden md:block shrink-0">
          <div className="text-[9px] xl:text-[10px] font-bold uppercase tracking-[0.2em] text-blue-300/80">
            Increment
          </div>
          <div className="font-display text-base xl:text-2xl font-bold text-emerald-300 flex items-center justify-end gap-0.5">
            {latestIncrement > 0 ? (
              <>
                <ArrowUpRight className="w-4 h-4 xl:w-5 xl:h-5" />
                {formatCurrency(latestIncrement, currencySymbol)}
              </>
            ) : (
              <span className="text-slate-400">—</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
