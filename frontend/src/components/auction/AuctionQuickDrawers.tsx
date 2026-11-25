import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  ArrowLeft,
  Shield,
  Users,
  Search,
  Play,
  Pause,
  SkipForward,
  Shuffle,
  CheckCircle2,
  XCircle,
  FastForward,
  RefreshCw,
  Undo2,
  Power,
  Gavel,
  Plus,
  Minus,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Sliders,
} from "lucide-react";
import { api, formatCurrency, resolveMediaUrl } from "../../services/api";
import { AuctionState, Player, Team } from "../../types";

export type QuickDrawerType = "T" | "P" | "M" | null;

interface Props {
  activeDrawer: QuickDrawerType;
  onClose: () => void;
  onOpenDrawer: (d: QuickDrawerType) => void;
  state: AuctionState;
  players: Player[];
  isAuthorizedOperator: boolean;
  selectedTeamIndex: number;
  onSelectTeamIndex: (idx: number) => void;
  tournamentIncrement: number;
  exactBidInput: string;
  onExactBidChange: (v: string) => void;
  targetBidAmount: number;
  selectedTeamCanBid: boolean;
  busy: boolean;
  onRunAction: (endpoint: string, payload?: Record<string, any>, okMsg?: string) => Promise<void>;
  onBidUp: () => void;
  onBidDown: () => void;
  onPlaceBid: () => void;
  onRequestConfirmSold: () => void;
  onRequestConfirmUnsold: () => void;
  onRequestConfirmReauction: () => void;
  onRequestConfirmUndo: () => void;
  onRequestConfirmEnd: () => void;
}

const TIER_STYLES: Record<string, { label: string; cls: string }> = {
  STAR: {
    label: "Star Player",
    cls: "bg-cyan-500/20 text-cyan-200 border border-cyan-400/45",
  },
  GOLD: {
    label: "Gold Player",
    cls: "bg-amber-500/20 text-amber-200 border border-amber-400/45",
  },
  SILVER: {
    label: "Silver Player",
    cls: "bg-slate-400/20 text-slate-200 border border-slate-300/40",
  },
};

function getReadableAuctionStatus(status: string): { label: string; cls: string } {
  if (status === "ON_BLOCK") {
    return {
      label: "In Auction",
      cls: "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50",
    };
  }
  if (status === "SOLD") {
    return {
      label: "Sold",
      cls: "bg-blue-600/30 text-sky-100 border border-sky-400/45",
    };
  }
  if (status === "UNSOLD") {
    return {
      label: "Unsold",
      cls: "bg-rose-500/25 text-rose-200 border border-rose-400/45",
    };
  }
  return {
    label: "Available",
    cls: "bg-blue-950/80 text-sky-200/90 border border-sky-400/25",
  };
}

export const AuctionQuickDrawers: React.FC<Props> = ({
  activeDrawer,
  onClose,
  onOpenDrawer,
  state,
  players,
  isAuthorizedOperator,
  selectedTeamIndex,
  onSelectTeamIndex,
  tournamentIncrement,
  exactBidInput,
  onExactBidChange,
  targetBidAmount,
  selectedTeamCanBid,
  busy,
  onRunAction,
  onBidUp,
  onBidDown,
  onPlaceBid,
  onRequestConfirmSold,
  onRequestConfirmUnsold,
  onRequestConfirmReauction,
  onRequestConfirmUndo,
  onRequestConfirmEnd,
}) => {
  const sym = state.tournament.currency_symbol || "₹";
  const teams = state.teams || [];
  const currentPlayer = state.current_player;
  const highestBidder = state.highest_bidder;
  const selectedTeam = teams[selectedTeamIndex] || null;
  const isLive = state.session.status === "LIVE";
  const isPaused = state.session.status === "PAUSED";

  // T - Team Detail drill-down state
  const [selectedTeamDetail, setSelectedTeamDetail] = useState<Team | null>(null);
  const [loadingTeamDetail, setLoadingTeamDetail] = useState(false);

  // P - Players Search & Filter state
  const [playerSearch, setPlayerSearch] = useState("");
  const [tierFilter, setTierFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");

  // Reset drill-down when drawer closes or changes
  useEffect(() => {
    if (activeDrawer !== "T") {
      setSelectedTeamDetail(null);
    }
  }, [activeDrawer]);

  // Refresh open team detail when auction updates (e.g. player gets sold)
  useEffect(() => {
    if (activeDrawer === "T" && selectedTeamDetail) {
      api
        .get<Team>(`/teams/${selectedTeamDetail.id}/`)
        .then((res) => setSelectedTeamDetail(res.data))
        .catch(() => {});
    }
  }, [state.session.updated_at]);

  const handleOpenTeamDetail = async (teamId: number) => {
    setLoadingTeamDetail(true);
    try {
      const res = await api.get<Team>(`/teams/${teamId}/`);
      setSelectedTeamDetail(res.data);
    } finally {
      setLoadingTeamDetail(false);
    }
  };

  const approvedPlayers = useMemo(
    () => players.filter((p) => p.registration_status === "APPROVED"),
    [players]
  );

  const filteredPlayers = useMemo(() => {
    return approvedPlayers.filter((p) => {
      const tier = (p.category_tier || "SILVER").toUpperCase();
      if (tierFilter && tier !== tierFilter) return false;
      if (statusFilter === "AVAILABLE" && !["UPCOMING", "SKIPPED"].includes(p.auction_status)) {
        return false;
      }
      if (statusFilter === "IN_AUCTION" && p.auction_status !== "ON_BLOCK") return false;
      if (statusFilter === "SOLD" && p.auction_status !== "SOLD") return false;
      if (statusFilter === "UNSOLD" && p.auction_status !== "UNSOLD") return false;

      if (playerSearch.trim()) {
        const q = playerSearch.toLowerCase();
        return (
          p.full_name.toLowerCase().includes(q) ||
          p.player_code.toLowerCase().includes(q) ||
          p.role_display.toLowerCase().includes(q) ||
          (p.city || "").toLowerCase().includes(q) ||
          (p.sold_to_team_name || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [approvedPlayers, tierFilter, statusFilter, playerSearch]);

  return (
    <AnimatePresence>
      {activeDrawer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-[#020818]/75 backdrop-blur-sm"
          onClick={onClose}
        >
          {/* =============================================================== */}
          {/* T — TEAMS OVERVIEW & COMPLETE FRANCHISE SQUAD DRILL-DOWN        */}
          {/* =============================================================== */}
          {activeDrawer === "T" && (
            <motion.div
              key="drawer-teams"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl h-full bg-[#061229] text-white border-l border-sky-400/25 shadow-2xl flex flex-col"
            >
              <div className="px-5 py-4 border-b border-sky-400/20 flex items-center justify-between bg-[#081938]">
                <div className="flex items-center gap-3">
                  {selectedTeamDetail && (
                    <button
                      type="button"
                      onClick={() => setSelectedTeamDetail(null)}
                      className="p-1.5 rounded-lg bg-blue-950 border border-sky-400/30 hover:bg-blue-900 text-sky-100"
                      title="Back to All Teams"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                  <div className="w-9 h-9 rounded-xl bg-blue-600/30 border border-cyan-400/40 flex items-center justify-center">
                    <Shield className="w-5 h-5 text-cyan-300" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-white">
                      {selectedTeamDetail ? selectedTeamDetail.name : `Tournament Teams (${teams.length})`}
                    </h2>
                    <p className="text-xs text-sky-300/75">
                      {selectedTeamDetail
                        ? "Complete franchise squad, spending & remaining budget"
                        : "Click any team card to inspect purchased players & budget breakdown"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-blue-900/70 text-sky-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto ipl-scrollbar p-5">
                {loadingTeamDetail ? (
                  <div className="py-16 text-center text-sky-200/75">Loading franchise details...</div>
                ) : selectedTeamDetail ? (
                  /* Team Detail View */
                  <div className="space-y-5">
                    <div className="rounded-2xl bg-[#0a1d42] border border-sky-400/25 p-5 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-[#040c1f] border-2 border-cyan-400/50 p-1 flex items-center justify-center overflow-hidden shrink-0">
                          {resolveMediaUrl(selectedTeamDetail.logo) ? (
                            <img
                              src={resolveMediaUrl(selectedTeamDetail.logo) || ""}
                              alt={selectedTeamDetail.name}
                              className="w-full h-full object-cover rounded-xl"
                            />
                          ) : (
                            <span className="font-display font-extrabold text-lg text-cyan-200">
                              {selectedTeamDetail.short_name}
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="px-2 py-0.5 rounded bg-blue-600/35 border border-sky-400/35 text-[11px] font-extrabold text-cyan-200">
                            {selectedTeamDetail.short_name}
                          </span>
                          <h3 className="font-display text-2xl font-extrabold text-white mt-1">
                            {selectedTeamDetail.name}
                          </h3>
                          {selectedTeamDetail.owner_name && (
                            <p className="text-xs text-sky-300/75">
                              Owner: {selectedTeamDetail.owner_name}
                              {selectedTeamDetail.city ? ` • ${selectedTeamDetail.city}` : ""}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 w-full sm:w-auto">
                        <div className="ipl-detail-tile rounded-xl px-3.5 py-2.5 text-center">
                          <div className="text-[10px] uppercase tracking-wider text-sky-300/75">
                            Total Spent
                          </div>
                          <div className="font-display text-base font-extrabold text-amber-300 mt-0.5">
                            {formatCurrency(selectedTeamDetail.amount_spent, sym)}
                          </div>
                        </div>
                        <div className="ipl-detail-tile rounded-xl px-3.5 py-2.5 text-center">
                          <div className="text-[10px] uppercase tracking-wider text-sky-300/75">
                            Remaining
                          </div>
                          <div className="font-display text-base font-extrabold text-cyan-300 mt-0.5">
                            {formatCurrency(selectedTeamDetail.remaining_purse, sym)}
                          </div>
                        </div>
                        <div className="ipl-detail-tile rounded-xl px-3.5 py-2.5 text-center">
                          <div className="text-[10px] uppercase tracking-wider text-sky-300/75">
                            Squad
                          </div>
                          <div className="font-display text-base font-extrabold text-white mt-0.5">
                            {selectedTeamDetail.players_purchased}/
                            {selectedTeamDetail.squad_size_target}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300 mb-3">
                        Purchased Players ({selectedTeamDetail.squad?.length || 0})
                      </h4>
                      {!selectedTeamDetail.squad || selectedTeamDetail.squad.length === 0 ? (
                        <div className="rounded-xl bg-[#091836] border border-sky-400/15 p-8 text-center text-sm text-sky-200/70">
                          No players purchased by this franchise yet.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {selectedTeamDetail.squad.map((p) => {
                            const tierInfo =
                              TIER_STYLES[(p.category_tier || "SILVER").toUpperCase()] ||
                              TIER_STYLES.SILVER;
                            return (
                              <div
                                key={p.id}
                                className="rounded-xl bg-[#0a1d42]/90 border border-sky-400/20 p-3 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-11 h-14 rounded-lg bg-blue-950 border border-sky-400/25 overflow-hidden shrink-0">
                                    {resolveMediaUrl(p.photo) ? (
                                      <img
                                        src={resolveMediaUrl(p.photo) || ""}
                                        alt={p.full_name}
                                        className="w-full h-full object-cover object-top"
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center font-display font-bold text-cyan-200">
                                        {p.full_name[0]}
                                      </div>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-sm text-white truncate">
                                      {p.full_name}
                                    </div>
                                    <div className="text-[11px] text-sky-200/75 truncate">
                                      {p.player_code} • {p.role_display}
                                    </div>
                                    <span
                                      className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${tierInfo.cls}`}
                                    >
                                      {tierInfo.label}
                                    </span>
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="text-[10px] uppercase text-sky-300/70">Sold</div>
                                  <div className="font-display text-sm font-extrabold text-cyan-300">
                                    {formatCurrency(p.sold_price, sym)}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* All Teams Grid */
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {teams.map((t) => {
                      const remainingToBuy = Math.max(0, t.squad_size - t.players_purchased);
                      const isLeading = highestBidder?.team_id === t.team_id;
                      return (
                        <button
                          key={t.team_id}
                          type="button"
                          onClick={() => handleOpenTeamDetail(t.team_id)}
                          className={`rounded-2xl p-4 text-left border transition-all flex flex-col justify-between gap-3 ${
                            isLeading
                              ? "bg-blue-900/55 border-cyan-400 shadow-[0_0_24px_rgba(34,211,238,0.22)]"
                              : "bg-[#0a1c40]/90 border-sky-400/20 hover:border-cyan-400/55 hover:bg-[#0e2552]"
                          }`}
                        >
                          <div className="flex items-center gap-3.5">
                            <div className="w-14 h-14 rounded-2xl bg-[#040c1f] border border-sky-400/35 p-1 flex items-center justify-center overflow-hidden shrink-0">
                              {resolveMediaUrl(t.logo) ? (
                                <img
                                  src={resolveMediaUrl(t.logo) || ""}
                                  alt={t.team_name}
                                  className="w-full h-full object-cover rounded-xl"
                                />
                              ) : (
                                <span className="font-display font-extrabold text-cyan-200">
                                  {t.short_name}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <span className="px-2 py-0.5 rounded bg-blue-600/35 border border-sky-400/35 text-[10px] font-extrabold text-cyan-200">
                                {t.short_name}
                              </span>
                              <div className="font-display text-lg font-extrabold text-white truncate mt-0.5">
                                {t.team_name}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-sky-400/15">
                            <div>
                              <div className="text-[10px] uppercase text-sky-300/70">Purse Left</div>
                              <div className="font-display text-sm font-extrabold text-cyan-300">
                                {formatCurrency(t.remaining_purse, sym)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase text-sky-300/70">Purchased</div>
                              <div className="font-display text-sm font-extrabold text-white">
                                {t.players_purchased}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase text-sky-300/70">To Buy</div>
                              <div className="font-display text-sm font-extrabold text-sky-100">
                                {remainingToBuy}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {teams.length === 0 && (
                      <div className="col-span-2 py-12 text-center text-sky-200/70 text-sm">
                        No approved teams registered yet.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* =============================================================== */}
          {/* P — COMPLETE TOURNAMENT PLAYERS LIST (SEARCH + FILTERS)         */}
          {/* =============================================================== */}
          {activeDrawer === "P" && (
            <motion.div
              key="drawer-players"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl h-full bg-[#061229] text-white border-l border-sky-400/25 shadow-2xl flex flex-col"
            >
              <div className="px-5 py-4 border-b border-sky-400/20 flex items-center justify-between bg-[#081938]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/30 border border-cyan-400/40 flex items-center justify-center">
                    <Users className="w-5 h-5 text-cyan-300" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-white">
                      Tournament Players ({approvedPlayers.length})
                    </h2>
                    <p className="text-xs text-sky-300/75">
                      Live status updates automatically when players are sold or marked unsold
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-blue-900/70 text-sky-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Search & Filter Toolbar */}
              <div className="px-5 py-3 border-b border-sky-400/20 bg-[#071530] flex flex-wrap items-center gap-2.5">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-sky-300/60 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={playerSearch}
                    onChange={(e) => setPlayerSearch(e.target.value)}
                    placeholder="Search serial, name, role, team..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#040c1f] border border-sky-400/25 text-sm text-white placeholder:text-sky-300/50 focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <select
                  value={tierFilter}
                  onChange={(e) => setTierFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#040c1f] border border-sky-400/25 text-xs font-semibold text-sky-100 focus:outline-none focus:border-cyan-400"
                >
                  <option value="">All Categories</option>
                  <option value="STAR">Star Player</option>
                  <option value="GOLD">Gold Player</option>
                  <option value="SILVER">Silver Player</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#040c1f] border border-sky-400/25 text-xs font-semibold text-sky-100 focus:outline-none focus:border-cyan-400"
                >
                  <option value="">All Statuses</option>
                  <option value="AVAILABLE">Available</option>
                  <option value="IN_AUCTION">In Auction</option>
                  <option value="SOLD">Sold</option>
                  <option value="UNSOLD">Unsold</option>
                </select>
              </div>

              {/* Players Table */}
              <div className="flex-1 overflow-y-auto ipl-scrollbar p-4">
                {filteredPlayers.length === 0 ? (
                  <div className="py-16 text-center text-sky-200/70 text-sm">
                    No players match your current filters.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredPlayers.map((p) => {
                      const tierInfo =
                        TIER_STYLES[(p.category_tier || "SILVER").toUpperCase()] ||
                        TIER_STYLES.SILVER;
                      const stInfo = getReadableAuctionStatus(p.auction_status);
                      const isCurrent = p.id === currentPlayer?.id;
                      const pPhoto = resolveMediaUrl(p.photo);

                      return (
                        <div
                          key={p.id}
                          className={`rounded-xl border p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                            isCurrent
                              ? "bg-blue-900/55 border-cyan-400/60"
                              : "bg-[#0a1c40]/85 border-sky-400/18 hover:border-sky-400/40"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-11 h-14 rounded-lg bg-[#040c1f] border border-sky-400/25 overflow-hidden shrink-0">
                              {pPhoto ? (
                                <img
                                  src={pPhoto}
                                  alt={p.full_name}
                                  className="w-full h-full object-cover object-top"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center font-display text-sm font-bold text-cyan-200">
                                  {p.full_name[0]}
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold text-cyan-300">
                                  {p.player_code}
                                </span>
                                <span className="font-display font-bold text-sm sm:text-base text-white truncate">
                                  {p.full_name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tierInfo.cls}`}
                                >
                                  {tierInfo.label}
                                </span>
                              </div>
                              <div className="text-xs text-sky-200/75 mt-0.5 flex flex-wrap items-center gap-x-2">
                                <span>{p.role_display}</span>
                                <span className="text-sky-500/40">•</span>
                                <span>{p.batting_style_display}</span>
                                <span className="text-sky-500/40">•</span>
                                <span>{p.bowling_style_display}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 ml-auto">
                            <div className="text-right">
                              <div className="text-[10px] uppercase text-sky-300/70">Base Price</div>
                              <div className="font-display text-sm font-bold text-white">
                                {formatCurrency(p.base_price, sym)}
                              </div>
                            </div>

                            <div className="text-right min-w-[105px]">
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${stInfo.cls}`}
                              >
                                {stInfo.label}
                              </span>
                              {p.auction_status === "SOLD" && (
                                <div className="text-[11px] text-cyan-300 font-semibold mt-0.5 truncate max-w-[140px]">
                                  {p.sold_to_team_name} ({formatCurrency(p.sold_price, sym)})
                                </div>
                              )}
                            </div>

                            {isAuthorizedOperator && (
                              <div>
                                {p.auction_status === "SOLD" || isCurrent ? null : p.auction_status ===
                                  "UNSOLD" ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      onRunAction(
                                        "reauction",
                                        { player_id: p.id },
                                        `${p.full_name} restored to available pool`
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-blue-950 border border-sky-400/35 hover:bg-blue-900 text-sky-100 text-xs font-semibold inline-flex items-center gap-1"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" /> Re-bid
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      onRunAction(
                                        "select-player",
                                        { player_id: p.id },
                                        `${p.full_name} brought on stage`
                                      );
                                      onClose();
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1"
                                  >
                                    <Play className="w-3 h-3" /> Present
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* =============================================================== */}
          {/* M — ORGANIZED AUCTION MANAGEMENT PANEL (ORGANIZER ONLY)         */}
          {/* =============================================================== */}
          {activeDrawer === "M" && isAuthorizedOperator && (
            <motion.div
              key="drawer-manage"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md h-full bg-[#061229] text-white border-l border-sky-400/25 shadow-2xl flex flex-col"
            >
              <div className="px-5 py-4 border-b border-sky-400/20 flex items-center justify-between bg-[#081938]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/30 border border-cyan-400/40 flex items-center justify-center">
                    <Sliders className="w-5 h-5 text-cyan-300" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-white">
                      Auction Management
                    </h2>
                    <p className="text-xs text-sky-300/75">
                      Live controls synchronized instantly to all screens
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-blue-900/70 text-sky-200"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto ipl-scrollbar p-4 space-y-4">
                {/* Group 1: Session State */}
                <div className="rounded-2xl bg-[#0a1c40]/90 border border-sky-400/20 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">
                      1. Auction Session
                    </h3>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-950 border border-sky-400/30 text-sky-100">
                      {state.session.status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {!isLive ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          onRunAction(
                            "start",
                            {},
                            isPaused ? "Auction resumed!" : "Live auction started!"
                          )
                        }
                        className="px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                      >
                        <Play className="w-4 h-4" /> {isPaused ? "Resume Auction" : "Start Auction"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRunAction("pause", {}, "Auction paused")}
                        className="px-3 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                      >
                        <Pause className="w-4 h-4" /> Pause Auction
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy || state.session.status === "COMPLETED"}
                      onClick={onRequestConfirmEnd}
                      className="px-3 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                    >
                      <Power className="w-4 h-4" /> End Auction
                    </button>
                  </div>
                </div>

                {/* Group 2: Player Presentation */}
                <div className="rounded-2xl bg-[#0a1c40]/90 border border-sky-400/20 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">
                    2. Player Presentation
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRunAction("next-player", {}, "Next player loaded")}
                      className="px-3 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                    >
                      <SkipForward className="w-4 h-4" /> Next Player
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        onRunAction(
                          "next-player",
                          { mode: "RANDOM" },
                          "Random player brought on stage"
                        )
                      }
                      className="px-3 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                    >
                      <Shuffle className="w-4 h-4" /> Random Player
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDrawer("P")}
                      className="px-3 py-2 rounded-xl bg-blue-950 hover:bg-blue-900 border border-sky-400/30 text-sky-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Users className="w-3.5 h-3.5 text-cyan-300" /> Select Player
                    </button>
                    <button
                      type="button"
                      disabled={busy || !currentPlayer}
                      onClick={() => onRunAction("skip", {}, "Player skipped")}
                      className="px-3 py-2 rounded-xl bg-blue-950 hover:bg-blue-900 border border-sky-400/30 text-sky-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
                    >
                      <FastForward className="w-3.5 h-3.5" /> Skip Player
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={busy || state.counts.unsold_count === 0}
                    onClick={onRequestConfirmReauction}
                    className="w-full px-3 py-2 rounded-xl bg-blue-950/90 hover:bg-blue-900 border border-sky-400/25 text-sky-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-cyan-300" /> Re-Auction Unsold Players (
                    {state.counts.unsold_count})
                  </button>
                </div>

                {/* Group 3: Live Bidding */}
                <div className="rounded-2xl bg-[#0a1c40]/90 border border-sky-400/20 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">
                    3. Live Bidding
                  </h3>

                  {/* Selected Franchise Selector */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        teams.length > 0 &&
                        onSelectTeamIndex((selectedTeamIndex - 1 + teams.length) % teams.length)
                      }
                      className="p-2 rounded-lg bg-blue-950 border border-sky-400/30 hover:bg-blue-900"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <select
                      value={selectedTeamIndex}
                      onChange={(e) => onSelectTeamIndex(Number(e.target.value))}
                      className="flex-1 px-3 py-2 rounded-lg bg-[#040c1f] border border-sky-400/30 text-xs font-bold text-white"
                    >
                      {teams.map((t, idx) => (
                        <option key={t.team_id} value={idx}>
                          {t.short_name} — {t.team_name} ({formatCurrency(t.remaining_purse, sym)})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        teams.length > 0 && onSelectTeamIndex((selectedTeamIndex + 1) % teams.length)
                      }
                      className="p-2 rounded-lg bg-blue-950 border border-sky-400/30 hover:bg-blue-900"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={
                        busy ||
                        !highestBidder ||
                        (currentPlayer
                          ? state.session.current_bid <= currentPlayer.base_price
                          : true)
                      }
                      onClick={onBidDown}
                      className="px-3 py-2 rounded-xl bg-blue-950 hover:bg-blue-900 border border-sky-400/30 text-sky-100 text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-35"
                    >
                      <Minus className="w-3.5 h-3.5" /> {formatCurrency(tournamentIncrement, sym)}
                    </button>
                    <button
                      type="button"
                      disabled={busy || !currentPlayer}
                      onClick={onBidUp}
                      className="px-3 py-2 rounded-xl bg-blue-600/30 hover:bg-blue-600/45 border border-cyan-400/45 text-cyan-200 text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-35"
                    >
                      <Plus className="w-3.5 h-3.5" /> {formatCurrency(tournamentIncrement, sym)}
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={exactBidInput}
                      onChange={(e) => onExactBidChange(e.target.value.replace(/[^\d]/g, ""))}
                      placeholder="Custom exact ₹..."
                      className="w-32 px-3 py-2 rounded-xl bg-[#040c1f] border border-sky-400/30 text-xs text-white placeholder:text-sky-300/50 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      disabled={!selectedTeamCanBid}
                      onClick={onPlaceBid}
                      className="flex-1 px-3 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:from-slate-700 disabled:to-slate-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <Gavel className="w-3.5 h-3.5" /> Bid {formatCurrency(targetBidAmount, sym)}
                      {selectedTeam ? ` (${selectedTeam.short_name})` : ""}
                    </button>
                  </div>
                </div>

                {/* Group 4: Verdict & Undo */}
                <div className="rounded-2xl bg-[#0a1c40]/90 border border-sky-400/20 p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-300">
                    4. Verdict & Safety
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy || !currentPlayer || !highestBidder}
                      onClick={onRequestConfirmSold}
                      className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Mark SOLD
                    </button>
                    <button
                      type="button"
                      disabled={busy || !currentPlayer}
                      onClick={onRequestConfirmUnsold}
                      className="px-3 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
                    >
                      <XCircle className="w-4 h-4" /> Mark UNSOLD
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onRequestConfirmUndo}
                    className="w-full px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
                  >
                    <Undo2 className="w-3.5 h-3.5" /> Undo Last Action
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
};
