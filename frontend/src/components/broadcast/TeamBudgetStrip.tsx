import React from "react";
import { Award, ChevronRight } from "lucide-react";
import { AuctionState } from "../../types";
import { formatCurrency, resolveMediaUrl } from "../../services/api";

interface Props {
  state: AuctionState;
}

export const TeamBudgetStrip: React.FC<Props> = ({ state }) => {
  const { teams, highest_bidder, recent_sales, upcoming_preview, counts, tournament } = state;
  const sym = tournament.currency_symbol;
  const lastSold = recent_sales[0] || null;
  const nextUp = upcoming_preview[0] || null;

  return (
    <footer className="relative z-20 px-4 py-2.5 bg-[#030a1c]/95 border-t border-cyan-400/30 flex items-center gap-3 overflow-hidden">
      {/* Team Purse & Squad Cards Strip */}
      <div className="flex-1 flex items-center gap-2 overflow-x-auto pb-0.5">
        {teams.map((t) => {
          const isLeading = highest_bidder?.team_id === t.team_id;
          const logo = resolveMediaUrl(t.logo);
          return (
            <div
              key={t.team_id}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl border shrink-0 transition-all duration-300 ${
                isLeading
                  ? "bg-cyan-500/25 border-cyan-300 shadow-[0_0_20px_rgba(0,229,255,0.45)] scale-[1.02]"
                  : "bg-[#071739]/85 border-blue-400/20"
              }`}
            >
              <div className="w-8 h-8 rounded-full bg-[#030b20] border border-cyan-400/40 flex items-center justify-center overflow-hidden shrink-0">
                {logo ? (
                  <img src={logo} alt={t.short_name} className="w-full h-full object-contain" />
                ) : (
                  <span className="font-display text-[11px] font-bold text-cyan-300">
                    {t.short_name}
                  </span>
                )}
              </div>
              <div className="leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-white">
                    {t.short_name}
                  </span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-blue-500/25 text-cyan-200">
                    {t.players_purchased}/{t.squad_size}
                  </span>
                </div>
                <div className="font-broadcast text-xs font-bold text-emerald-300">
                  {formatCurrency(t.remaining_purse, sym)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Compact Recent Sale & Next Up Ticker */}
      <div className="hidden xl:flex items-center gap-2.5 shrink-0 pl-3 border-l border-cyan-400/25">
        {lastSold && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/35">
            <Award className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="leading-tight">
              <div className="text-[9px] uppercase tracking-widest text-amber-300 font-bold">
                Last Sold
              </div>
              <div className="text-xs font-bold text-white whitespace-nowrap">
                {lastSold.full_name} → {lastSold.sold_to_team_name}{" "}
                <span className="text-amber-300">
                  ({formatCurrency(lastSold.sold_price, sym)})
                </span>
              </div>
            </div>
          </div>
        )}

        {nextUp && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-500/15 border border-blue-400/30">
            <ChevronRight className="w-4 h-4 text-cyan-300 shrink-0" />
            <div className="leading-tight">
              <div className="text-[9px] uppercase tracking-widest text-cyan-300 font-bold">
                Next Up ({counts.sold_count} Sold)
              </div>
              <div className="text-xs font-semibold text-blue-100 whitespace-nowrap">
                {nextUp.full_name} ({nextUp.role_display})
              </div>
            </div>
          </div>
        )}
      </div>
    </footer>
  );
};
