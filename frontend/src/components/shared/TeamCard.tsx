import React from "react";
import { formatCurrency, resolveMediaUrl } from "../../services/api";

export const TEAM_GRID_CLASS = "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4";

export interface TeamCardData {
  id: number;
  name: string;
  short_name: string;
  logo?: string | null;
  owner_name?: string;
  city?: string;
  total_purse?: number;
  amount_spent?: number;
  remaining_purse: number;
  max_bid_allowed?: number;
  min_reserve_required?: number;
  players_purchased: number;
  squad_size_target: number;
  registration_status?: string;
}

interface TeamCardProps {
  team: TeamCardData;
  currencySymbol?: string;
  theme?: "dark" | "light";
  onClick?: () => void;
  badge?: React.ReactNode;
  extraContent?: React.ReactNode;
  actions?: React.ReactNode;
}

export const TeamCard: React.FC<TeamCardProps> = ({
  team,
  currencySymbol = "₹",
  theme = "light",
  onClick,
  badge,
  extraContent,
  actions,
}) => {
  const isDark = theme === "dark";
  const logoUrl = resolveMediaUrl(team.logo);
  const showMaxBid = typeof team.max_bid_allowed === "number";

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 transition-all ${
        isDark
          ? "bg-[#12295c]/95 border-blue-400/25 hover:border-amber-400/65 text-white"
          : "surface-card hover:border-blue-300 text-slate-900"
      } ${onClick ? "cursor-pointer" : ""}`}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-14 h-14 rounded-full border-2 p-0.5 flex items-center justify-center overflow-hidden shrink-0 ${
                isDark
                  ? "bg-[#0a193a] border-amber-400/70"
                  : "bg-slate-100 border-blue-200"
              }`}
            >
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={team.short_name}
                  className="w-full h-full object-cover rounded-full"
                />
              ) : (
                <span
                  className={`font-display text-sm font-extrabold ${
                    isDark ? "text-amber-300" : "text-blue-800"
                  }`}
                >
                  {team.short_name}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider ${
                    isDark
                      ? "bg-amber-400/20 text-amber-200 border border-amber-400/45"
                      : "bg-blue-50 text-blue-800 border border-blue-200"
                  }`}
                >
                  {team.short_name}
                </span>
                {badge}
              </div>
              <h3
                className={`font-display text-lg font-extrabold truncate mt-0.5 ${
                  isDark ? "text-white" : "text-slate-900"
                }`}
              >
                {team.name}
              </h3>
              {(team.owner_name || team.city) && (
                <p
                  className={`text-xs truncate ${
                    isDark ? "text-blue-200/75" : "text-slate-500"
                  }`}
                >
                  {team.owner_name ? `Owner: ${team.owner_name}` : ""}
                  {team.owner_name && team.city ? " • " : ""}
                  {team.city || ""}
                </p>
              )}
            </div>
          </div>
        </div>

        <div
          className={`grid grid-cols-3 gap-2 rounded-xl p-2.5 text-center border ${
            isDark
              ? "bg-[#09183a]/90 border-blue-400/20"
              : "bg-slate-50 border-slate-200"
          }`}
        >
          <div>
            <div
              className={`text-[10px] uppercase tracking-wider font-semibold ${
                isDark ? "text-blue-200/70" : "text-slate-500"
              }`}
            >
              Purse Left
            </div>
            <div
              className={`font-display text-sm font-extrabold mt-0.5 ${
                isDark ? "text-white" : "text-emerald-700"
              }`}
            >
              {formatCurrency(team.remaining_purse, currencySymbol)}
            </div>
          </div>

          <div
            title={
              showMaxBid && typeof team.min_reserve_required === "number"
                ? `Max safe bid for next player (Reserve for remaining slots: ${formatCurrency(
                    team.min_reserve_required,
                    currencySymbol
                  )})`
                : undefined
            }
          >
            <div
              className={`text-[10px] uppercase tracking-wider font-semibold ${
                showMaxBid
                  ? isDark
                    ? "text-amber-300"
                    : "text-amber-700"
                  : isDark
                  ? "text-blue-200/70"
                  : "text-slate-500"
              }`}
            >
              {showMaxBid ? "Max Bid" : "Spent"}
            </div>
            <div
              className={`font-display text-sm font-extrabold mt-0.5 ${
                showMaxBid
                  ? isDark
                    ? "text-amber-200"
                    : "text-amber-800"
                  : isDark
                  ? "text-amber-300"
                  : "text-slate-800"
              }`}
            >
              {formatCurrency(
                showMaxBid ? team.max_bid_allowed : team.amount_spent ?? 0,
                currencySymbol
              )}
            </div>
          </div>

          <div>
            <div
              className={`text-[10px] uppercase tracking-wider font-semibold ${
                isDark ? "text-blue-200/70" : "text-slate-500"
              }`}
            >
              Players
            </div>
            <div
              className={`font-display text-sm font-extrabold mt-0.5 ${
                isDark ? "text-blue-100" : "text-blue-800"
              }`}
            >
              {team.players_purchased}/{team.squad_size_target}
            </div>
          </div>
        </div>

        {extraContent}
      </div>

      {actions && (
        <div
          className={`pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 ${
            isDark ? "border-blue-400/20" : "border-slate-200"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {actions}
        </div>
      )}
    </div>
  );
};
