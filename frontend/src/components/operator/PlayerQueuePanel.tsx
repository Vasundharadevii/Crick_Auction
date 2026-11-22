import React, { useMemo, useState } from "react";
import { Search, Play, RotateCcw } from "lucide-react";
import { Player, PlayerCategory } from "../../types";
import { formatCurrency, resolveMediaUrl } from "../../services/api";

interface Props {
  players: Player[];
  categories: PlayerCategory[];
  currentPlayerId: number | null;
  currencySymbol: string;
  onSelectPlayer: (playerId: number) => void;
  onReauctionPlayer: (playerId: number) => void;
  busy: boolean;
}

export const PlayerQueuePanel: React.FC<Props> = ({
  players,
  categories,
  currentPlayerId,
  currencySymbol,
  onSelectPlayer,
  onReauctionPlayer,
  busy,
}) => {
  const [tab, setTab] = useState<"UPCOMING" | "SOLD" | "UNSOLD" | "ALL">("UPCOMING");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  const approvedPlayers = useMemo(
    () => players.filter((p) => p.registration_status === "APPROVED"),
    [players]
  );

  const filtered = useMemo(() => {
    return approvedPlayers.filter((p) => {
      if (tab === "UPCOMING" && !["UPCOMING", "ON_BLOCK", "SKIPPED"].includes(p.auction_status)) {
        return false;
      }
      if (tab === "SOLD" && p.auction_status !== "SOLD") return false;
      if (tab === "UNSOLD" && p.auction_status !== "UNSOLD") return false;
      if (roleFilter && p.role !== roleFilter) return false;
      if (categoryFilter && String(p.category) !== categoryFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (
          !p.full_name.toLowerCase().includes(q) &&
          !p.player_code.toLowerCase().includes(q) &&
          !p.city.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [approvedPlayers, tab, search, roleFilter, categoryFilter]);

  const counts = useMemo(
    () => ({
      UPCOMING: approvedPlayers.filter((p) =>
        ["UPCOMING", "ON_BLOCK", "SKIPPED"].includes(p.auction_status)
      ).length,
      SOLD: approvedPlayers.filter((p) => p.auction_status === "SOLD").length,
      UNSOLD: approvedPlayers.filter((p) => p.auction_status === "UNSOLD").length,
      ALL: approvedPlayers.length,
    }),
    [approvedPlayers]
  );

  return (
    <div className="glass-card rounded-2xl flex flex-col h-full overflow-hidden">
      <div className="p-3 border-b border-cyan-400/20 space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold uppercase tracking-widest text-cyan-300">
            Player Queue
          </h3>
          <span className="text-[11px] text-slate-400">{filtered.length} shown</span>
        </div>

        {/* Status Tabs */}
        <div className="grid grid-cols-4 gap-1 bg-[#040c22] p-1 rounded-lg">
          {(["UPCOMING", "SOLD", "UNSOLD", "ALL"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`py-1 px-1 rounded text-[10px] font-bold uppercase transition ${
                tab === t
                  ? "bg-cyan-500 text-slate-950"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              {t === "UPCOMING" ? "Queue" : t} ({counts[t]})
            </button>
          ))}
        </div>

        {/* Search & Filters */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, code, city..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#040c22] border border-cyan-400/20 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-2 py-1.5 rounded-lg bg-[#040c22] border border-cyan-400/20 text-[11px] text-slate-200 focus:outline-none"
          >
            <option value="">All Roles</option>
            <option value="BATTER">Batter</option>
            <option value="BOWLER">Bowler</option>
            <option value="ALL_ROUNDER">All-Rounder</option>
            <option value="WICKETKEEPER">Wicketkeeper</option>
            <option value="WICKETKEEPER_BATTER">WK-Batter</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-2 py-1.5 rounded-lg bg-[#040c22] border border-cyan-400/20 text-[11px] text-slate-200 focus:outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Scrollable Queue List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {filtered.length === 0 && (
          <div className="text-center py-8 text-xs text-slate-400">No players match filters.</div>
        )}
        {filtered.map((p) => {
          const isCurrent = p.id === currentPlayerId;
          const photo = resolveMediaUrl(p.photo);
          return (
            <div
              key={p.id}
              className={`p-2 rounded-xl border flex items-center justify-between gap-2 transition ${
                isCurrent
                  ? "bg-cyan-500/20 border-cyan-400 shadow-neon-cyan"
                  : "bg-[#061433]/85 border-blue-400/15 hover:border-cyan-400/40"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#030a1c] border border-cyan-400/30 overflow-hidden shrink-0">
                  {photo ? (
                    <img src={photo} alt={p.full_name} className="w-full h-full object-cover object-top" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs font-bold text-cyan-300">
                      {p.full_name[0]}
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                    <span className="text-cyan-400 font-mono text-[10px]">{p.player_code}</span>
                    {p.full_name}
                  </div>
                  <div className="text-[10px] text-blue-200/75 truncate">
                    {p.role_display} • Base {formatCurrency(p.base_price, currencySymbol)}
                  </div>
                  {p.auction_status === "SOLD" && (
                    <div className="text-[10px] font-semibold text-amber-300 truncate">
                      SOLD → {p.sold_to_team_name} ({formatCurrency(p.sold_price, currencySymbol)})
                    </div>
                  )}
                </div>
              </div>

              <div className="shrink-0">
                {p.auction_status === "SOLD" ? (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                    SOLD
                  </span>
                ) : p.auction_status === "UNSOLD" ? (
                  <button
                    disabled={busy}
                    onClick={() => onReauctionPlayer(p.id)}
                    title="Move back to auction queue"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-600/80 hover:bg-blue-500 text-white text-[10px] font-bold transition disabled:opacity-40"
                  >
                    <RotateCcw className="w-3 h-3" /> Re-bid
                  </button>
                ) : isCurrent ? (
                  <span className="px-2 py-0.5 rounded bg-cyan-400 text-slate-950 text-[10px] font-black">
                    LIVE
                  </span>
                ) : (
                  <button
                    disabled={busy}
                    onClick={() => onSelectPlayer(p.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500 hover:text-slate-950 border border-cyan-400/40 text-cyan-200 text-[10px] font-bold transition disabled:opacity-40"
                  >
                    <Play className="w-3 h-3" /> Bring
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
