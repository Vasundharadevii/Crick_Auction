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
  Star,
  Keyboard,
  Eye,
  Download,
  FileText,
  Radio,
  Check,
} from "lucide-react";
import { api, formatCurrency, resolveMediaUrl } from "../../services/api";
import { AuctionState, Player, PlayerDisplaySettings, Team } from "../../types";

const SafeThumb: React.FC<{
  src: string | null;
  alt: string;
  className?: string;
  fallback: React.ReactNode;
}> = ({ src, alt, className, fallback }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (!src || failed) return <>{fallback}</>;
  return <img src={src} alt={alt} className={className} onError={() => setFailed(true)} />;
};

export const DEFAULT_DISPLAY_SETTINGS: PlayerDisplaySettings = {
  show_category: true,
  show_base_price: true,
  show_serial_number: true,
  show_role: true,
  show_batting_style: true,
  show_bowling_style: true,
  show_age: true,
  show_city: true,
  show_overseas: true,
  show_stats: true,
};

const DISPLAY_SETTING_OPTIONS: Array<{
  key: keyof PlayerDisplaySettings;
  label: string;
  desc: string;
}> = [
  { key: "show_category", label: "Player Category", desc: "Star / Gold / Silver badges & filters" },
  { key: "show_base_price", label: "Base Price", desc: "Opening base price & pool card base" },
  { key: "show_serial_number", label: "Player Serial Number", desc: "LOT plaque & P.No serial code" },
  { key: "show_role", label: "Player Role", desc: "Batter, Bowler, All-Rounder, Keeper" },
  { key: "show_batting_style", label: "Batting Hand", desc: "Right-Hand / Left-Hand batting style" },
  { key: "show_bowling_style", label: "Bowling Style", desc: "Pace, spin, or bowling arm style" },
  { key: "show_age", label: "Player Age", desc: "Age in years on details card" },
  { key: "show_city", label: "City / Location", desc: "Player city or hometown" },
  { key: "show_overseas", label: "Overseas Badge", desc: "Overseas player indicator" },
  { key: "show_stats", label: "Player Statistics", desc: "Matches, Runs, Wickets & Strike Rate" },
];

export type QuickDrawerType = "T" | "P" | "M" | null;

interface Props {
  activeDrawer: QuickDrawerType;
  onClose: () => void;
  onOpenDrawer: (d: QuickDrawerType) => void;
  state: AuctionState;
  players: Player[];
  isAuthorizedOperator: boolean;
  selectedTeamIndex: number | null;
  onSelectTeamIndex: (idx: number | null) => void;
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
  onUpdateDisplaySettings: (updates: Partial<PlayerDisplaySettings>) => Promise<void>;
  onUpdateBidIncrement: (amount: number) => Promise<void>;
  onDownloadPdf?: (kind: "results" | "players") => void;
  downloadingPdf?: "" | "results" | "players";
}

const TIER_BADGES: Record<string, { label: string; short: string; cls: string }> = {
  STAR: {
    label: "Star Player",
    short: "STAR",
    cls: "bg-amber-400/20 text-amber-200 border border-amber-400/55",
  },
  GOLD: {
    label: "Gold Player",
    short: "GOLD",
    cls: "bg-yellow-500/18 text-yellow-200 border border-yellow-400/45",
  },
  SILVER: {
    label: "Silver Player",
    short: "SILVER",
    cls: "bg-blue-400/18 text-blue-100 border border-blue-300/40",
  },
};

function getAuctionStatusMeta(status: string): { label: string; cls: string } {
  if (status === "SOLD") {
    return {
      label: "Sold",
      cls: "bg-emerald-500/20 text-emerald-300 border border-emerald-400/50",
    };
  }
  if (status === "UNSOLD") {
    return {
      label: "Unsold",
      cls: "bg-rose-500/20 text-rose-300 border border-rose-400/50",
    };
  }
  if (status === "ON_BLOCK") {
    return {
      label: "In Auction",
      cls: "bg-amber-400/20 text-amber-200 border border-amber-400/55",
    };
  }
  return {
    label: "Available",
    cls: "bg-blue-500/20 text-blue-200 border border-blue-400/40",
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
  onUpdateDisplaySettings,
  onUpdateBidIncrement,
  onDownloadPdf,
  downloadingPdf = "",
}) => {
  const [customIncInput, setCustomIncInput] = useState<string>("");
  const [copiedObsUrl, setCopiedObsUrl] = useState<boolean>(false);
  const sym = state.tournament.currency_symbol || "₹";
  const teams = state.teams || [];
  const currentPlayer = state.current_player;
  const highestBidder = state.highest_bidder;
  const selectedTeam = selectedTeamIndex !== null ? teams[selectedTeamIndex] || null : null;
  const isLive = state.session.status === "LIVE";
  const displaySettings: PlayerDisplaySettings = {
    ...DEFAULT_DISPLAY_SETTINGS,
    ...(state.settings.display_settings || {}),
  };
  const isPaused = state.session.status === "PAUSED";

  // T - Team Detail drill-down
  const [selectedTeamDetail, setSelectedTeamDetail] = useState<Team | null>(null);
  const [loadingTeamDetail, setLoadingTeamDetail] = useState(false);

  // P - Players Category & Status Filters
  const [playerSearch, setPlayerSearch] = useState("");
  const [categoryTab, setCategoryTab] = useState<"ALL" | "STAR" | "GOLD" | "SILVER">("ALL");
  const [statusFilter, setStatusFilter] = useState<"" | "AVAILABLE" | "SOLD" | "UNSOLD">("");

  useEffect(() => {
    if (!displaySettings.show_category && categoryTab !== "ALL") {
      setCategoryTab("ALL");
    }
  }, [displaySettings.show_category, categoryTab]);

  useEffect(() => {
    if (activeDrawer !== "T") {
      setSelectedTeamDetail(null);
    }
  }, [activeDrawer]);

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

  // Dynamic category summaries calculated directly from live tournament player records
  const categorySummaries = useMemo(() => {
    const calc = (list: Player[]) => {
      const total = list.length;
      const sumBase = list.reduce((acc, p) => acc + Number(p.base_price || 0), 0);
      const avgBase = total > 0 ? Math.round(sumBase / total) : 0;
      const remaining = list.filter((p) =>
        ["UPCOMING", "SKIPPED", "ON_BLOCK"].includes(p.auction_status)
      ).length;
      return { total, avgBase, remaining };
    };

    const starList = approvedPlayers.filter((p) => (p.category_tier || "SILVER") === "STAR");
    const goldList = approvedPlayers.filter((p) => (p.category_tier || "SILVER") === "GOLD");
    const silverList = approvedPlayers.filter((p) => (p.category_tier || "SILVER") === "SILVER");

    return [
      { key: "ALL" as const, title: "ALL", subtitle: "All Players", ...calc(approvedPlayers) },
      { key: "STAR" as const, title: "STAR", subtitle: "Star Players", ...calc(starList) },
      { key: "GOLD" as const, title: "GOLD", subtitle: "Gold Players", ...calc(goldList) },
      { key: "SILVER" as const, title: "SILVER", subtitle: "Silver Players", ...calc(silverList) },
    ];
  }, [approvedPlayers]);

  const filteredPlayers = useMemo(() => {
    return approvedPlayers.filter((p) => {
      const tier = (p.category_tier || "SILVER").toUpperCase();
      if (categoryTab !== "ALL" && tier !== categoryTab) return false;
      if (
        statusFilter === "AVAILABLE" &&
        !["UPCOMING", "SKIPPED", "ON_BLOCK"].includes(p.auction_status)
      ) {
        return false;
      }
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
  }, [approvedPlayers, categoryTab, statusFilter, playerSearch]);

  return (
    <AnimatePresence>
      {activeDrawer && (
        <div
          className={`fixed inset-0 z-50 flex ${
            activeDrawer === "P" ? "items-center justify-center p-3 sm:p-6" : "items-center justify-end"
          } bg-[#06112b]/70 backdrop-blur-sm`}
          onClick={onClose}
        >
          {/* =============================================================== */}
          {/* T — TEAMS PANEL & COMPLETE SQUAD DRILL-DOWN                     */}
          {/* =============================================================== */}
          {activeDrawer === "T" && (
            <motion.div
              key="drawer-teams"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl h-full bg-[#0c1e46] text-white border-l border-blue-400/30 shadow-2xl flex flex-col"
            >
              <div className="px-6 py-4 border-b border-blue-400/20 flex items-center justify-between bg-[#102759]">
                <div className="flex items-center gap-3">
                  {selectedTeamDetail && (
                    <button
                      type="button"
                      onClick={() => setSelectedTeamDetail(null)}
                      className="p-1.5 rounded-lg bg-blue-900/70 border border-blue-400/35 hover:bg-blue-800 text-blue-100"
                      title="Back to All Teams"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                  <div className="w-9 h-9 rounded-xl bg-blue-600/40 border border-amber-400/45 flex items-center justify-center">
                    <Shield className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-white">
                      {selectedTeamDetail
                        ? `${selectedTeamDetail.short_name} — ${selectedTeamDetail.name}`
                        : `Tournament Teams (${teams.length})`}
                    </h2>
                    <p className="text-xs text-blue-200/80">
                      {selectedTeamDetail
                        ? "Purchased squad, total spent & remaining budget"
                        : "Select any team card to inspect purchased players & purse details"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {onDownloadPdf && (
                    <button
                      type="button"
                      disabled={downloadingPdf === "results"}
                      onClick={() => onDownloadPdf("results")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-300/40 text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                      title="Download full team squads & auction prices PDF"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {downloadingPdf === "results" ? "Preparing..." : "Results PDF"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1.5 rounded-lg hover:bg-blue-800/70 text-blue-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto ipl-scrollbar p-5">
                {loadingTeamDetail ? (
                  <div className="py-16 text-center text-blue-200">Loading franchise details...</div>
                ) : selectedTeamDetail ? (
                  <div className="space-y-5">
                    <div className="rounded-2xl bg-[#132c63] border border-blue-400/30 p-5 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-full bg-[#0a193a] border-2 border-amber-400/70 p-1 flex items-center justify-center overflow-hidden shrink-0">
                          {resolveMediaUrl(selectedTeamDetail.logo) ? (
                            <img
                              src={resolveMediaUrl(selectedTeamDetail.logo) || ""}
                              alt={selectedTeamDetail.short_name}
                              className="w-full h-full object-cover rounded-full"
                            />
                          ) : (
                            <span className="font-display font-extrabold text-lg text-amber-300">
                              {selectedTeamDetail.short_name}
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/50 text-xs font-extrabold text-amber-200">
                            {selectedTeamDetail.short_name}
                          </span>
                          <h3 className="font-display text-2xl font-extrabold text-white mt-1">
                            {selectedTeamDetail.name}
                          </h3>
                          {selectedTeamDetail.owner_name && (
                            <p className="text-xs text-blue-200/80">
                              Owner: {selectedTeamDetail.owner_name}
                              {selectedTeamDetail.city ? ` • ${selectedTeamDetail.city}` : ""}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 w-full sm:w-auto">
                        <div className="ipl-detail-tile rounded-xl px-3.5 py-2.5 text-center">
                          <div className="text-[10px] uppercase tracking-wider text-blue-200/75">
                            Total Spent
                          </div>
                          <div className="font-display text-base font-extrabold text-amber-300 mt-0.5">
                            {formatCurrency(selectedTeamDetail.amount_spent, sym)}
                          </div>
                        </div>
                        <div className="ipl-detail-tile rounded-xl px-3.5 py-2.5 text-center">
                          <div className="text-[10px] uppercase tracking-wider text-blue-200/75">
                            Remaining
                          </div>
                          <div className="font-display text-base font-extrabold text-white mt-0.5">
                            {formatCurrency(selectedTeamDetail.remaining_purse, sym)}
                          </div>
                        </div>
                        <div className="ipl-detail-tile rounded-xl px-3.5 py-2.5 text-center">
                          <div className="text-[10px] uppercase tracking-wider text-blue-200/75">
                            Total Players
                          </div>
                          <div className="font-display text-base font-extrabold text-blue-200 mt-0.5">
                            {selectedTeamDetail.players_purchased}/
                            {selectedTeamDetail.squad_size_target}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300 mb-3">
                        Purchased Players ({selectedTeamDetail.squad?.length || 0})
                      </h4>
                      {!selectedTeamDetail.squad || selectedTeamDetail.squad.length === 0 ? (
                        <div className="rounded-xl bg-[#102554] border border-blue-400/20 p-8 text-center text-sm text-blue-200/75">
                          No players purchased by this team yet.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {selectedTeamDetail.squad.map((p) => {
                            const tierInfo =
                              TIER_BADGES[(p.category_tier || "SILVER").toUpperCase()] ||
                              TIER_BADGES.SILVER;
                            return (
                              <div
                                key={p.id}
                                className="rounded-xl bg-[#132c63] border border-blue-400/25 p-3 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-12 h-12 rounded-full bg-blue-950 border border-amber-400/45 overflow-hidden shrink-0">
                                    {resolveMediaUrl(p.photo) ? (
                                      <img
                                        src={resolveMediaUrl(p.photo) || ""}
                                        alt={p.full_name}
                                        className="w-full h-full object-cover object-top"
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center font-display font-bold text-blue-100">
                                        {p.full_name[0]}
                                      </div>
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-sm text-white truncate">
                                      {p.full_name}
                                    </div>
                                    <div className="text-[11px] text-blue-200/75 truncate">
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
                                  <div className="text-[10px] uppercase text-emerald-300 font-semibold">
                                    Sold
                                  </div>
                                  <div className="font-display text-sm font-extrabold text-white">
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {teams.map((t) => {
                      const isLeading = highestBidder?.team_id === t.team_id;
                      return (
                        <button
                          key={t.team_id}
                          type="button"
                          onClick={() => handleOpenTeamDetail(t.team_id)}
                          className={`rounded-2xl p-4 text-left border transition-all flex flex-col items-center text-center gap-3 ${
                            isLeading
                              ? "bg-blue-800/75 border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.22)]"
                              : "bg-[#12295c] border-blue-400/25 hover:border-amber-400/60 hover:bg-[#173370]"
                          }`}
                        >
                          <div className="w-16 h-16 rounded-full bg-[#0a193a] border-2 border-amber-400/55 p-1 flex items-center justify-center overflow-hidden">
                            <SafeThumb
                              src={resolveMediaUrl(t.logo)}
                              alt={t.short_name}
                              className="w-full h-full object-cover rounded-full"
                              fallback={
                                <span className="font-display text-lg font-extrabold text-amber-300">
                                  {t.short_name}
                                </span>
                              }
                            />
                          </div>

                          <div>
                            <div className="font-display text-xl font-extrabold tracking-wide text-white">
                              {t.short_name}
                            </div>
                          </div>

                          <div className="w-full grid grid-cols-2 gap-2 pt-2.5 border-t border-blue-400/20">
                            <div>
                              <div className="text-[10px] uppercase text-blue-200/70">Purse Left</div>
                              <div className="font-display text-xs sm:text-sm font-extrabold text-amber-300">
                                {formatCurrency(t.remaining_purse, sym)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] uppercase text-blue-200/70">Players</div>
                              <div className="font-display text-xs sm:text-sm font-extrabold text-white">
                                {t.players_purchased}/{t.squad_size}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {teams.length === 0 && (
                      <div className="col-span-3 py-12 text-center text-blue-200/75 text-sm">
                        No approved teams registered yet.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* =============================================================== */}
          {/* P — PLAYERS MODAL: 4 CATEGORY SUMMARY FILTER CARDS + 4-COL GRID */}
          {/* =============================================================== */}
          {activeDrawer === "P" && (
            <motion.div
              key="modal-players"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-6xl max-h-[90vh] bg-[#0c1e46] text-white border border-blue-400/35 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-blue-400/20 flex items-center justify-between bg-[#102759] shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/40 border border-amber-400/45 flex items-center justify-center">
                    <Users className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                      Tournament Players Pool
                    </h2>
                    <p className="text-xs text-blue-200/80">
                      Filter by category or search players — live auction status updates automatically
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {isAuthorizedOperator && state.counts.unsold_count > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onRequestConfirmReauction}
                      className="px-3 py-1.5 rounded-lg ipl-gold-btn text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Re-Auction Unsold ({state.counts.unsold_count})
                    </button>
                  )}
                  {onDownloadPdf && (
                    <button
                      type="button"
                      disabled={downloadingPdf === "players"}
                      onClick={() => onDownloadPdf("players")}
                      className="px-3 py-1.5 rounded-lg bg-[#0d1f49] hover:bg-[#173575] border border-blue-300/35 text-blue-100 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                      title="Download all registered player details as PDF"
                    >
                      <FileText className="w-3.5 h-3.5 text-amber-300" />
                      {downloadingPdf === "players" ? "Preparing..." : "Players PDF"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1.5 rounded-lg hover:bg-blue-800/70 text-blue-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* 4 Interactive Category Filter & Dynamic Summary Cards (Hidden if Player Category display is off) */}
              <div className="px-6 pt-4 pb-3 border-b border-blue-400/20 bg-[#0e224e] space-y-3 shrink-0">
                {displaySettings.show_category && (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {categorySummaries.map((cat) => {
                      const isActive = categoryTab === cat.key;
                      const accentText =
                        cat.key === "STAR"
                          ? "text-amber-300"
                          : cat.key === "GOLD"
                          ? "text-yellow-300"
                          : cat.key === "SILVER"
                          ? "text-blue-200"
                          : "text-white";
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => setCategoryTab(cat.key)}
                          className={`rounded-xl p-3.5 text-left border transition-all ${
                            isActive
                              ? "bg-blue-700/75 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.2)]"
                              : "bg-[#132b60]/85 border-blue-400/25 hover:border-blue-300/50 hover:bg-[#173370]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-display text-sm font-extrabold tracking-wider ${accentText}`}>
                              {cat.title}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-blue-950/80 border border-blue-400/30 text-xs font-bold text-white">
                              {cat.total} Players
                            </span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-2 gap-2 pt-2 border-t border-blue-400/15 text-[11px]">
                            {displaySettings.show_base_price ? (
                              <div>
                                <div className="text-blue-200/70">Avg Base</div>
                                <div className="font-display font-bold text-white">
                                  {formatCurrency(cat.avgBase, sym)}
                                </div>
                              </div>
                            ) : (
                              <div>
                                <div className="text-blue-200/70">Total Pool</div>
                                <div className="font-display font-bold text-white">
                                  {cat.total}
                                </div>
                              </div>
                            )}
                            <div className="text-right">
                              <div className="text-blue-200/70">Remaining</div>
                              <div className="font-display font-bold text-amber-300">
                                {cat.remaining} Left
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Search & Status Filter Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-blue-200/60 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={playerSearch}
                      onChange={(e) => setPlayerSearch(e.target.value)}
                      placeholder="Search serial, player name, role, or team..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#09183a] border border-blue-400/30 text-sm text-white placeholder:text-blue-200/50 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { key: "", label: "All" },
                        { key: "AVAILABLE", label: "Available" },
                        { key: "SOLD", label: "Sold" },
                        { key: "UNSOLD", label: "Unsold" },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.key || "ALL_ST"}
                        type="button"
                        onClick={() => setStatusFilter(st.key)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                          statusFilter === st.key
                            ? "bg-amber-400 text-slate-950 border-amber-300"
                            : "bg-[#0a193a] text-blue-100 border-blue-400/25 hover:bg-blue-900/70"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Responsive 4-Column Player Cards Grid (NOT a Table!) */}
              <div className="flex-1 overflow-y-auto ipl-scrollbar p-5">
                {filteredPlayers.length === 0 ? (
                  <div className="py-16 text-center text-blue-200/75 text-sm">
                    No players found matching your current filter.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {filteredPlayers.map((p) => {
                      const tierInfo =
                        TIER_BADGES[(p.category_tier || "SILVER").toUpperCase()] ||
                        TIER_BADGES.SILVER;
                      const stInfo = getAuctionStatusMeta(p.auction_status);
                      const isCurrent = p.id === currentPlayer?.id;
                      const pPhoto = resolveMediaUrl(p.photo);

                      return (
                        <div
                          key={p.id}
                          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all ${
                            isCurrent
                              ? "bg-blue-800/70 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.2)]"
                              : "bg-[#12295c]/90 border-blue-400/22 hover:border-blue-300/50"
                          }`}
                        >
                          <div>
                            {/* Top Row: Serial + Category Badge (Controlled by Player Display Settings) */}
                            {(displaySettings.show_serial_number || displaySettings.show_category) && (
                              <div className="flex items-center justify-between gap-1.5 mb-2.5">
                                {displaySettings.show_serial_number ? (
                                  <span className="font-mono text-[11px] font-bold text-blue-200">
                                    {p.player_code}
                                  </span>
                                ) : (
                                  <span />
                                )}
                                {displaySettings.show_category && (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide ${tierInfo.cls}`}
                                  >
                                    {tierInfo.short}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Photo + Name + Role + Base Price */}
                            <div className="flex items-center gap-3">
                              <div className="w-14 h-14 rounded-full bg-[#09183a] border-2 border-amber-400/45 overflow-hidden shrink-0">
                                <SafeThumb
                                  src={pPhoto}
                                  alt={p.full_name}
                                  className="w-full h-full object-cover object-top"
                                  fallback={
                                    <div className="w-full h-full flex items-center justify-center font-display text-base font-extrabold text-blue-100">
                                      {p.full_name[0]}
                                    </div>
                                  }
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="font-display text-sm font-extrabold text-white truncate">
                                  {p.full_name}
                                </div>
                                {displaySettings.show_role && (
                                  <div className="text-[11px] text-blue-200/80 truncate">
                                    {p.role_display}
                                  </div>
                                )}
                                {displaySettings.show_base_price && (
                                  <div className="text-[11px] font-bold text-amber-300 mt-0.5">
                                    Base: {formatCurrency(p.base_price, sym)}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Status & Sold Team Info + Organizer Quick Action */}
                          <div className="pt-2.5 border-t border-blue-400/20 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${stInfo.cls}`}
                              >
                                {stInfo.label}
                              </span>
                              {p.auction_status === "SOLD" && (
                                <div className="text-[11px] text-emerald-300 font-semibold truncate mt-0.5">
                                  {p.sold_to_team_name} • {formatCurrency(p.sold_price, sym)}
                                </div>
                              )}
                            </div>

                            {isAuthorizedOperator && (
                              <div className="shrink-0">
                                {p.auction_status === "SOLD" || isCurrent ? null : p.auction_status ===
                                  "UNSOLD" ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      onRunAction(
                                        "reauction",
                                        { player_id: p.id, auto_load: !currentPlayer },
                                        `${p.full_name} restored for re-auction`
                                      );
                                      if (!currentPlayer) onClose();
                                    }}
                                    className="px-2 py-1 rounded-lg bg-amber-400/20 border border-amber-400/50 hover:bg-amber-400/30 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1"
                                  >
                                    <RotateCcw className="w-3 h-3" /> Re-Auction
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
                                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold inline-flex items-center gap-1"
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
              className="w-full max-w-md h-full bg-[#0c1e46] text-white border-l border-blue-400/30 shadow-2xl flex flex-col"
            >
              <div className="px-5 py-4 border-b border-blue-400/20 flex items-center justify-between bg-[#102759]">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center">
                    <Sliders className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg font-extrabold text-white">
                      Auction Management
                    </h2>
                    <p className="text-xs text-blue-200/80">
                      All controls update the live broadcast instantly
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-lg hover:bg-blue-800/70 text-blue-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto ipl-scrollbar p-4 space-y-4">
                {/* Group 1: Session Controls */}
                <div className="rounded-2xl bg-[#12295c] border border-blue-400/25 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
                      1. Auction Session
                    </h3>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-950 border border-blue-400/30 text-blue-100">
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
                        <Play className="w-4 h-4" /> {isPaused ? "Resume" : "Start Auction"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRunAction("pause", {}, "Auction paused")}
                        className="px-3 py-2.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                      >
                        <Pause className="w-4 h-4" /> Pause Auction
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy || state.session.status === "COMPLETED"}
                      onClick={onRequestConfirmEnd}
                      className="px-3 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                    >
                      <Power className="w-4 h-4" /> End Auction
                    </button>
                  </div>
                </div>

                {/* Group 2: Player Presentation */}
                <div className="rounded-2xl bg-[#12295c] border border-blue-400/25 p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
                    2. Player Presentation
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRunAction("next-player", {}, "Next player loaded")}
                      className="px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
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
                      className="px-3 py-2 rounded-xl bg-blue-950/90 hover:bg-blue-900 border border-blue-400/30 text-blue-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Star className="w-3.5 h-3.5 text-amber-300" /> Present Player
                    </button>
                    <button
                      type="button"
                      disabled={busy || !currentPlayer}
                      onClick={() => onRunAction("skip", {}, "Player skipped")}
                      className="px-3 py-2 rounded-xl bg-blue-950/90 hover:bg-blue-900 border border-blue-400/30 text-blue-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
                    >
                      <FastForward className="w-3.5 h-3.5" /> Skip Player
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={busy || state.counts.unsold_count === 0}
                    onClick={onRequestConfirmReauction}
                    className="w-full px-3 py-2 rounded-xl bg-blue-950/90 hover:bg-blue-900 border border-blue-400/25 text-blue-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-amber-300" /> Re-Auction Unsold (
                    {state.counts.unsold_count})
                  </button>
                </div>

                {/* Group 3: Live Bidding & Custom Bid Increment */}
                <div className="rounded-2xl bg-[#12295c] border border-blue-400/25 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
                      3. Live Bidding & Bid Increment
                    </h3>
                    <span className="px-2 py-0.5 rounded bg-blue-950 border border-amber-400/40 font-mono text-[11px] font-bold text-amber-300">
                      Step: {formatCurrency(tournamentIncrement, sym)}
                    </span>
                  </div>

                  {/* Quick Bid Increment Presets + Custom Amount */}
                  <div className="rounded-xl bg-[#09183a]/90 border border-blue-400/25 p-3 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-blue-200/85">
                      Configured Bid Increment
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[5000, 10000, 25000].map((preset) => {
                        const isActive = tournamentIncrement === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            disabled={busy}
                            onClick={() => onUpdateBidIncrement(preset)}
                            className={`py-1.5 rounded-lg text-xs font-extrabold border transition disabled:opacity-40 ${
                              isActive
                                ? "bg-amber-400 text-slate-950 border-amber-200 shadow-sm"
                                : "bg-[#12295c] hover:bg-blue-800 text-white border-blue-400/30"
                            }`}
                          >
                            {formatCurrency(preset, sym)}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={customIncInput}
                        onChange={(e) => setCustomIncInput(e.target.value.replace(/[^\d]/g, ""))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const n = Number(customIncInput);
                            if (n > 0) {
                              onUpdateBidIncrement(n);
                              setCustomIncInput("");
                            }
                          }
                        }}
                        placeholder="Custom increment..."
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#05102b] border border-blue-400/30 text-xs font-mono text-white placeholder:text-blue-200/50 focus:outline-none focus:border-amber-400"
                      />
                      <button
                        type="button"
                        disabled={busy || !customIncInput || Number(customIncInput) <= 0}
                        onClick={() => {
                          const n = Number(customIncInput);
                          if (n > 0) {
                            onUpdateBidIncrement(n);
                            setCustomIncInput("");
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition disabled:opacity-35"
                      >
                        Apply
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        teams.length > 0 &&
                        onSelectTeamIndex(
                          selectedTeamIndex === null
                            ? teams.length - 1
                            : (selectedTeamIndex - 1 + teams.length) % teams.length
                        )
                      }
                      className="p-2 rounded-lg bg-blue-950 border border-blue-400/30 hover:bg-blue-900"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <select
                      value={selectedTeamIndex === null ? "" : selectedTeamIndex}
                      onChange={(e) =>
                        onSelectTeamIndex(e.target.value === "" ? null : Number(e.target.value))
                      }
                      className="flex-1 px-3 py-2 rounded-lg bg-[#09183a] border border-blue-400/30 text-xs font-bold text-white"
                    >
                      <option value="">Select Team...</option>
                      {teams.map((t, idx) => (
                        <option key={t.team_id} value={idx}>
                          {t.short_name} — {t.team_name} ({formatCurrency(t.remaining_purse, sym)})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        teams.length > 0 &&
                        onSelectTeamIndex(
                          selectedTeamIndex === null ? 0 : (selectedTeamIndex + 1) % teams.length
                        )
                      }
                      className="p-2 rounded-lg bg-blue-950 border border-blue-400/30 hover:bg-blue-900"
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
                      className="px-3 py-2 rounded-xl bg-blue-950 hover:bg-blue-900 border border-blue-400/30 text-blue-100 text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-35"
                    >
                      <Minus className="w-3.5 h-3.5" /> {formatCurrency(tournamentIncrement, sym)}
                    </button>
                    <button
                      type="button"
                      disabled={busy || !currentPlayer}
                      onClick={onBidUp}
                      className="px-3 py-2 rounded-xl bg-blue-600/35 hover:bg-blue-600/50 border border-amber-400/50 text-amber-200 text-xs font-bold inline-flex items-center justify-center gap-1 disabled:opacity-35"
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
                      placeholder="Exact ₹..."
                      className="w-28 px-3 py-2 rounded-xl bg-[#09183a] border border-blue-400/30 text-xs text-white placeholder:text-blue-200/50 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      disabled={!selectedTeamCanBid}
                      onClick={onPlaceBid}
                      className="flex-1 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <Gavel className="w-3.5 h-3.5" /> Bid {formatCurrency(targetBidAmount, sym)}
                      {selectedTeam ? ` (${selectedTeam.short_name})` : ""}
                    </button>
                  </div>
                </div>

                {/* Group 4: Sold / Unsold & Undo */}
                <div className="rounded-2xl bg-[#12295c] border border-blue-400/25 p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
                    4. Verdict & Safety
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy || !currentPlayer || !highestBidder}
                      onClick={onRequestConfirmSold}
                      className="px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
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
                    className="w-full px-3 py-2 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
                  >
                    <Undo2 className="w-3.5 h-3.5" /> Undo Last Action
                  </button>
                </div>

                {/* Group 5: Organizer-Controlled Player Display Settings */}
                <div className="rounded-2xl bg-[#12295c] border border-amber-400/35 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Eye className="w-4 h-4 text-amber-300 shrink-0" />
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
                          Player Display Settings
                        </h3>
                        <p className="text-[11px] text-blue-200/75 mt-0.5">
                          Control which player fields appear on the live auction screen.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUpdateDisplaySettings(DEFAULT_DISPLAY_SETTINGS)}
                      className="px-2.5 py-1 rounded-lg bg-blue-950/90 hover:bg-blue-900 border border-blue-400/30 text-[10px] font-bold uppercase tracking-wider text-blue-100 shrink-0 transition disabled:opacity-40"
                    >
                      Show All
                    </button>
                  </div>

                  <div className="divide-y divide-blue-400/15 rounded-xl bg-[#09183a]/85 border border-blue-400/20 px-3">
                    {DISPLAY_SETTING_OPTIONS.map((opt) => {
                      const enabled = Boolean(displaySettings[opt.key]);
                      return (
                        <div
                          key={opt.key}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white">{opt.label}</div>
                            <div className="text-[10px] text-blue-200/70 truncate">{opt.desc}</div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`Toggle ${opt.label}`}
                            disabled={busy}
                            onClick={() =>
                              onUpdateDisplaySettings({ [opt.key]: !enabled })
                            }
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus:outline-none disabled:opacity-50 ${
                              enabled
                                ? "bg-amber-400 border-amber-300"
                                : "bg-slate-700/90 border-blue-300/25"
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                enabled ? "translate-x-6" : "translate-x-1"
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-blue-200/70">
                    Saved automatically per tournament. Never alters stored player records.
                  </p>
                </div>

                {/* Group 6: OBS Broadcast Overlay & PDF Reports */}
                <div className="rounded-2xl bg-[#12295c] border border-blue-400/25 p-4 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">
                    6. OBS Broadcast Overlay & PDF Reports
                  </h3>
                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const obsUrl = `${window.location.origin}/auction/${state.tournament.id}/live-overlay`;
                        navigator.clipboard.writeText(obsUrl).catch(() => {});
                        setCopiedObsUrl(true);
                        window.setTimeout(() => setCopiedObsUrl(false), 2500);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl bg-blue-600/90 hover:bg-blue-500 border border-amber-300/50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition"
                      title="Copy transparent 1920×1080 OBS Studio Browser Source URL"
                    >
                      {copiedObsUrl ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-300" /> Copied OBS Overlay URL!
                        </>
                      ) : (
                        <>
                          <Radio className="w-4 h-4 text-amber-300" /> Copy OBS Live Overlay URL
                        </>
                      )}
                    </button>
                    {onDownloadPdf && (
                      <>
                        <button
                          type="button"
                          disabled={downloadingPdf === "players"}
                          onClick={() => onDownloadPdf("players")}
                          className="w-full px-3 py-2.5 rounded-xl bg-[#09183a] hover:bg-blue-900 border border-blue-400/35 text-blue-100 text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <FileText className="w-4 h-4 text-amber-300" />
                          {downloadingPdf === "players"
                            ? "Preparing Players PDF..."
                            : "Download Registered Players PDF"}
                        </button>
                        <button
                          type="button"
                          disabled={downloadingPdf === "results"}
                          onClick={() => onDownloadPdf("results")}
                          className="w-full px-3 py-2.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 border border-emerald-300/40 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <Download className="w-4 h-4" />
                          {downloadingPdf === "results"
                            ? "Preparing Results PDF..."
                            : "Download Auction Results PDF"}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Compact Keyboard Shortcuts Reference */}
                <div className="rounded-xl bg-[#09183a] border border-blue-400/20 p-3 text-[11px] text-blue-200/80 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-white">
                    <Keyboard className="w-3.5 h-3.5 text-amber-300" /> Keyboard Controls (Active on Screen)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <span>
                      <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-blue-400/30 font-mono text-[10px]">
                        ← →
                      </kbd>{" "}
                      Switch Team
                    </span>
                    <span>
                      <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-blue-400/30 font-mono text-[10px]">
                        CSK
                      </kbd>{" "}
                      Type Team Code
                    </span>
                    <span>
                      <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-blue-400/30 font-mono text-[10px]">
                        ↑ / ↓
                      </kbd>{" "}
                      +/- {formatCurrency(tournamentIncrement, sym)}
                    </span>
                    <span>
                      <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-blue-400/30 font-mono text-[10px]">
                        Enter
                      </kbd>{" "}
                      Bid / Confirm Sold
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
};
