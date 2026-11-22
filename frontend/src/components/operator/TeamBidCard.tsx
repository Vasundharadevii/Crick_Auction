import React from "react";
import { AlertTriangle, Gavel, ShieldAlert, CheckCircle2 } from "lucide-react";
import { TeamAuctionState } from "../../types";
import { formatCurrency, resolveMediaUrl } from "../../services/api";

interface Props {
  team: TeamAuctionState;
  isLeading: boolean;
  currencySymbol: string;
  hasCurrentPlayer: boolean;
  busy: boolean;
  targetBidAmount: number;
  onBid: (teamId: number, amount: number) => void;
}

export const TeamBidCard: React.FC<Props> = ({
  team,
  isLeading,
  currencySymbol,
  hasCurrentPlayer,
  busy,
  targetBidAmount,
  onBid,
}) => {
  const logo = resolveMediaUrl(team.logo);
  const canAffordTarget = !isLeading && targetBidAmount <= team.max_bid_allowed && team.players_purchased < team.max_squad_size;
  const canPlaceBid = hasCurrentPlayer && canAffordTarget && !busy;

  return (
    <div
      className={`rounded-xl p-3 border transition-all ${
        isLeading
          ? "bg-cyan-500/20 border-cyan-300 shadow-[0_0_20px_rgba(0,229,255,0.3)]"
          : team.can_bid
          ? "bg-[#061433]/90 border-blue-400/20 hover:border-cyan-400/45"
          : "bg-[#050e24]/80 border-slate-700/50 opacity-80"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-full bg-[#030a1c] border border-cyan-400/40 flex items-center justify-center overflow-hidden shrink-0">
            {logo ? (
              <img src={logo} alt={team.short_name} className="w-full h-full object-contain" />
            ) : (
              <span className="font-display text-xs font-bold text-cyan-300">{team.short_name}</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-white truncate flex items-center gap-1.5">
              {team.team_name}
              {isLeading && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950 text-[9px] font-black uppercase">
                  <CheckCircle2 className="w-2.5 h-2.5" /> Leading
                </span>
              )}
            </div>
            <div className="text-[11px] text-blue-200/80">
              Squad:{" "}
              <strong className="text-white">
                {team.players_purchased}/{team.squad_size}
              </strong>{" "}
              <span className="text-slate-400">
                (Min {team.min_squad_size} • {team.remaining_slots} left)
              </span>
            </div>
          </div>
        </div>

        <button
          disabled={!canPlaceBid}
          onClick={() => onBid(team.team_id, targetBidAmount)}
          title={
            !canAffordTarget && !isLeading
              ? `Exceeds max bid allowed (${formatCurrency(team.max_bid_allowed, currencySymbol)})`
              : team.ineligible_reason || `Place bid for ${team.team_name}`
          }
          className={`shrink-0 px-3.5 py-2 rounded-lg font-display text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition ${
            canPlaceBid
              ? "bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 shadow-neon-cyan cursor-pointer"
              : "bg-slate-800 text-slate-500 cursor-not-allowed"
          }`}
        >
          <Gavel className="w-3.5 h-3.5" />
          Bid {formatCurrency(targetBidAmount, currencySymbol)}
        </button>
      </div>

      {/* Exact Budget & Dynamic Max Bid Breakdown (Section 11) */}
      <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-[10px] bg-[#030b1f]/85 rounded-lg p-2 border border-blue-400/10">
        <div>
          <span className="block text-slate-400 uppercase">Remaining</span>
          <span className="font-bold text-emerald-300">
            {formatCurrency(team.remaining_purse, currencySymbol)}
          </span>
        </div>
        <div>
          <span className="block text-slate-400 uppercase">Spent</span>
          <span className="font-bold text-amber-300">
            {formatCurrency(team.amount_spent, currencySymbol)}
          </span>
        </div>
        <div>
          <span className="block text-slate-400 uppercase">
            Reserve ({team.slots_required_after_current})
          </span>
          <span className="font-bold text-blue-200">
            {formatCurrency(team.min_reserve_required, currencySymbol)}
          </span>
        </div>
        <div>
          <span className="block text-cyan-300 uppercase font-semibold">Max Bid</span>
          <span className="font-display text-xs font-bold text-cyan-300">
            {formatCurrency(team.max_bid_allowed, currencySymbol)}
          </span>
        </div>
      </div>

      {!team.can_bid && team.ineligible_reason && !isLeading && (
        <div className="mt-1.5 flex items-start gap-1.5 text-[10px] text-red-300 bg-red-500/10 border border-red-500/25 rounded-md px-2 py-1">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{team.ineligible_reason}</span>
        </div>
      )}

      {team.pool_warning && (
        <div className="mt-1.5 flex items-start gap-1.5 text-[10px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-md px-2 py-1">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{team.pool_warning}</span>
        </div>
      )}
    </div>
  );
};
