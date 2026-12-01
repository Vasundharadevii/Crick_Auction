import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  ArrowLeft,
  Shield,
  Users,
  Search,
  Play,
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
  Pencil,
} from "lucide-react";
import {
  api,
  CRICKET_TEAM_FALLBACK,
  downloadApiFile,
  extractErrorMessage,
  formatCurrency,
  formatPlayerSerial,
  resolveMediaUrl,
} from "../../services/api";
import { AuctionState, Player, PlayerDisplaySettings, Team } from "../../types";
import { PLAYER_GRID_CLASS, PlayerCard } from "../shared/PlayerCard";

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

export type QuickDrawerType = "T" | "R" | "P" | "M" | null;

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
  exactBidInput?: string;
  onExactBidChange?: (v: string) => void;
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
  onRequestConfirmResetDemo?: () => void;
  onUpdateDisplaySettings: (updates: Partial<PlayerDisplaySettings>) => Promise<void>;
  onUpdateBidIncrement: (amount: number) => Promise<void>;
  onDownloadPdf?: (kind: "results" | "players" | "teams") => void;
  downloadingPdf?: "" | "results" | "players" | "teams";
  initialTeamId?: number | null;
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
  onRequestConfirmResetDemo,
  onUpdateDisplaySettings,
  onUpdateBidIncrement,
  onDownloadPdf,
  downloadingPdf = "",
  initialTeamId = null,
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

  // T - Team Detail drill-down, Inline Purse Edit, Keyboard Arrow Navigation & Smart Search
  const [selectedTeamDetail, setSelectedTeamDetail] = useState<Team | null>(null);
  const [loadingTeamDetail, setLoadingTeamDetail] = useState(false);
  const [teamSearch, setTeamSearch] = useState("");
  const [focusedTeamIdx, setFocusedTeamIdx] = useState<number | null>(null);
  const [downloadingEntityKey, setDownloadingEntityKey] = useState<string>("");
  const [editingPurseTeamId, setEditingPurseTeamId] = useState<number | null>(null);
  const [purseDraft, setPurseDraft] = useState<string>("");
  const [savingPurse, setSavingPurse] = useState(false);

  // P - Players Category & Status Filters
  const [playerSearch, setPlayerSearch] = useState("");
  const [categoryTab, setCategoryTab] = useState<"ALL" | "STAR" | "GOLD" | "SILVER">("ALL");
  const [statusFilter, setStatusFilter] = useState<"" | "AVAILABLE" | "SOLD" | "UNSOLD">("");

  // R - Retained / Pre-Purchased Players by Team (with ArrowLeft / ArrowRight navigation)
  const [selectedRetentionTeamId, setSelectedRetentionTeamId] = useState<number | null>(null);
  const [focusedRetentionIdx, setFocusedRetentionIdx] = useState<number | null>(null);
  const [showAllRetentionTeams, setShowAllRetentionTeams] = useState<boolean>(false);

  const handleDownloadTeamPdf = async (teamId: number, shortName: string) => {
    const key = `team-${teamId}`;
    if (downloadingEntityKey) return;
    setDownloadingEntityKey(key);
    try {
      const safe = shortName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      await downloadApiFile(`/teams/${teamId}/pdf/`, `team-${safe || teamId}.pdf`);
    } catch (err: any) {
      alert(extractErrorMessage(err, "Could not download team PDF."));
    } finally {
      setDownloadingEntityKey("");
    }
  };

  useEffect(() => {
    if (!displaySettings.show_category && categoryTab !== "ALL") {
      setCategoryTab("ALL");
    }
  }, [displaySettings.show_category, categoryTab]);

  useEffect(() => {
    if (activeDrawer !== "T") {
      setSelectedTeamDetail(null);
      setEditingPurseTeamId(null);
      setFocusedTeamIdx(null);
    }
    if (activeDrawer !== "R") {
      setSelectedRetentionTeamId(null);
      setFocusedRetentionIdx(null);
    }
  }, [activeDrawer]);

  useEffect(() => {
    if (activeDrawer === "T" && initialTeamId) {
      handleOpenTeamDetail(initialTeamId);
    }
  }, [activeDrawer, initialTeamId]);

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
    setEditingPurseTeamId(null);
    try {
      const res = await api.get<Team>(`/teams/${teamId}/`);
      setSelectedTeamDetail(res.data);
    } finally {
      setLoadingTeamDetail(false);
    }
  };

  const handleSavePurse = async (teamId: number, teamLabel: string) => {
    const val = Number(purseDraft);
    if (!Number.isFinite(val) || val < 0) {
      alert("Please enter a valid purse amount.");
      return;
    }
    setSavingPurse(true);
    try {
      await onRunAction(
        "team-purse",
        { team_id: teamId, total_purse: val },
        `${teamLabel} purse updated to ${formatCurrency(val, sym)}`
      );
      setEditingPurseTeamId(null);
      if (selectedTeamDetail && selectedTeamDetail.id === teamId) {
        const res = await api.get<Team>(`/teams/${teamId}/`);
        setSelectedTeamDetail(res.data);
      }
    } finally {
      setSavingPurse(false);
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
    const q = playerSearch.trim().toLowerCase();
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

      if (q) {
        const serial = formatPlayerSerial(p.player_code, p.id).toLowerCase();
        const numericQ = /^\d+$/.test(q) ? parseInt(q, 10) : null;
        const serialNum = parseInt(serial, 10);
        return (
          p.full_name.toLowerCase().includes(q) ||
          serial.includes(q) ||
          (numericQ !== null && !Number.isNaN(serialNum) && serialNum === numericQ) ||
          (p.player_code || "").toLowerCase().includes(q) ||
          p.role_display.toLowerCase().includes(q) ||
          (p.city || "").toLowerCase().includes(q) ||
          (p.sold_to_team_name || "").toLowerCase().includes(q) ||
          (p.sold_to_team_short_name || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [approvedPlayers, categoryTab, statusFilter, playerSearch]);

  const filteredTeamsWithMatches = useMemo(() => {
    const q = teamSearch.trim().toLowerCase();
    return teams
      .map((t) => {
        const ownedPlayers = approvedPlayers.filter(
          (p) => p.auction_status === "SOLD" && p.sold_to_team === t.team_id
        );
        if (!q) {
          return { team: t, matchedPlayers: [] as Player[], matched: true };
        }
        const teamMatch =
          (t.team_name || "").toLowerCase().includes(q) ||
          (t.short_name || "").toLowerCase().includes(q);
        const matchedPlayers = ownedPlayers.filter((p) => {
          const serial = formatPlayerSerial(p.player_code, p.id).toLowerCase();
          return (
            p.full_name.toLowerCase().includes(q) ||
            serial.includes(q) ||
            (p.player_code || "").toLowerCase().includes(q)
          );
        });
        return { team: t, matchedPlayers, matched: teamMatch || matchedPlayers.length > 0 };
      })
      .filter((entry) => entry.matched);
  }, [teams, approvedPlayers, teamSearch]);

  // Index of currently inspected team in T (Team Squad view)
  const currentTeamDetailIdx = useMemo(() => {
    if (!selectedTeamDetail) return -1;
    return teams.findIndex((t) => t.team_id === selectedTeamDetail.id);
  }, [teams, selectedTeamDetail]);

  const hasPrevTeam = currentTeamDetailIdx > 0;
  const hasNextTeam = currentTeamDetailIdx >= 0 && currentTeamDetailIdx < teams.length - 1;

  const handleStepTeamDetail = (delta: -1 | 1) => {
    if (loadingTeamDetail || teams.length === 0) return;
    if (selectedTeamDetail) {
      const nextIdx = currentTeamDetailIdx + delta;
      if (nextIdx >= 0 && nextIdx < teams.length) {
        handleOpenTeamDetail(teams[nextIdx].team_id);
      }
      return;
    }
    // On Teams Grid: move focused highlight left/right without wrapping
    const list = filteredTeamsWithMatches;
    if (list.length === 0) return;
    if (delta === 1) {
      const next = focusedTeamIdx === null ? 0 : Math.min(list.length - 1, focusedTeamIdx + 1);
      setFocusedTeamIdx(next);
    } else {
      if (focusedTeamIdx === null || focusedTeamIdx <= 0) return;
      setFocusedTeamIdx(focusedTeamIdx - 1);
    }
  };

  // Keyboard ArrowLeft / ArrowRight navigation inside T modal (stops cleanly at first & last team)
  useEffect(() => {
    if (activeDrawer !== "T") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (selectedTeamDetail) {
          if (currentTeamDetailIdx > 0 && !loadingTeamDetail) {
            handleOpenTeamDetail(teams[currentTeamDetailIdx - 1].team_id);
          }
        } else if (focusedTeamIdx !== null && focusedTeamIdx > 0) {
          setFocusedTeamIdx(focusedTeamIdx - 1);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (selectedTeamDetail) {
          if (currentTeamDetailIdx >= 0 && currentTeamDetailIdx < teams.length - 1 && !loadingTeamDetail) {
            handleOpenTeamDetail(teams[currentTeamDetailIdx + 1].team_id);
          }
        } else if (filteredTeamsWithMatches.length > 0) {
          setFocusedTeamIdx((prev) =>
            prev === null ? 0 : Math.min(filteredTeamsWithMatches.length - 1, prev + 1)
          );
        }
      } else if (e.key === "Enter" && !selectedTeamDetail && focusedTeamIdx !== null) {
        const chosen = filteredTeamsWithMatches[focusedTeamIdx];
        if (chosen) {
          e.preventDefault();
          handleOpenTeamDetail(chosen.team.team_id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeDrawer,
    selectedTeamDetail,
    currentTeamDetailIdx,
    loadingTeamDetail,
    teams,
    focusedTeamIdx,
    filteredTeamsWithMatches,
  ]);

  // R - Retention Teams & Retained Players list
  const allRetentionTeamGroups = useMemo(() => {
    return teams.map((t) => {
      const retained = approvedPlayers.filter(
        (p) => Boolean(p.is_pre_purchased) && p.auction_status === "SOLD" && p.sold_to_team === t.team_id
      );
      const retainedSpend = retained.reduce((sum, p) => sum + Number(p.sold_price || 0), 0);
      return { team: t, retained, retainedSpend };
    });
  }, [teams, approvedPlayers]);

  const retentionTeamsWithPlayers = useMemo(
    () => allRetentionTeamGroups.filter((g) => g.retained.length > 0),
    [allRetentionTeamGroups]
  );

  const visibleRetentionTeams = useMemo(() => {
    if (showAllRetentionTeams || retentionTeamsWithPlayers.length === 0) {
      return allRetentionTeamGroups;
    }
    return retentionTeamsWithPlayers;
  }, [showAllRetentionTeams, retentionTeamsWithPlayers, allRetentionTeamGroups]);

  const selectedRetentionIdx = useMemo(() => {
    if (selectedRetentionTeamId === null) return -1;
    return visibleRetentionTeams.findIndex((g) => g.team.team_id === selectedRetentionTeamId);
  }, [visibleRetentionTeams, selectedRetentionTeamId]);

  const selectedRetentionGroup =
    selectedRetentionIdx >= 0 ? visibleRetentionTeams[selectedRetentionIdx] : null;
  const hasPrevRetentionTeam = selectedRetentionIdx > 0;
  const hasNextRetentionTeam =
    selectedRetentionIdx >= 0 && selectedRetentionIdx < visibleRetentionTeams.length - 1;

  const handleStepRetentionTeam = (delta: -1 | 1) => {
    if (visibleRetentionTeams.length === 0) return;
    if (selectedRetentionGroup) {
      const nextIdx = selectedRetentionIdx + delta;
      if (nextIdx >= 0 && nextIdx < visibleRetentionTeams.length) {
        setSelectedRetentionTeamId(visibleRetentionTeams[nextIdx].team.team_id);
      }
      return;
    }
    if (delta === 1) {
      setFocusedRetentionIdx((prev) =>
        prev === null ? 0 : Math.min(visibleRetentionTeams.length - 1, prev + 1)
      );
    } else {
      setFocusedRetentionIdx((prev) => (prev === null || prev <= 0 ? prev : prev - 1));
    }
  };

  // Keyboard ArrowLeft / ArrowRight navigation inside R modal (stops cleanly at first & last team)
  useEffect(() => {
    if (activeDrawer !== "R") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (selectedRetentionGroup) {
          if (selectedRetentionIdx > 0) {
            setSelectedRetentionTeamId(visibleRetentionTeams[selectedRetentionIdx - 1].team.team_id);
          }
        } else if (focusedRetentionIdx !== null && focusedRetentionIdx > 0) {
          setFocusedRetentionIdx(focusedRetentionIdx - 1);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (selectedRetentionGroup) {
          if (selectedRetentionIdx >= 0 && selectedRetentionIdx < visibleRetentionTeams.length - 1) {
            setSelectedRetentionTeamId(visibleRetentionTeams[selectedRetentionIdx + 1].team.team_id);
          }
        } else if (visibleRetentionTeams.length > 0) {
          setFocusedRetentionIdx((prev) =>
            prev === null ? 0 : Math.min(visibleRetentionTeams.length - 1, prev + 1)
          );
        }
      } else if (e.key === "Enter" && !selectedRetentionGroup && focusedRetentionIdx !== null) {
        const chosen = visibleRetentionTeams[focusedRetentionIdx];
        if (chosen) {
          e.preventDefault();
          setSelectedRetentionTeamId(chosen.team.team_id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeDrawer,
    selectedRetentionGroup,
    selectedRetentionIdx,
    visibleRetentionTeams,
    focusedRetentionIdx,
  ]);

  return (
    <AnimatePresence>
      {activeDrawer && (
        <div
          className={`fixed inset-0 z-50 flex ${
            activeDrawer === "P" || activeDrawer === "T" || activeDrawer === "R"
              ? "items-center justify-center p-2 sm:p-4"
              : "items-center justify-end"
          } bg-[#06112b]/70 backdrop-blur-sm`}
          onClick={onClose}
        >
          {/* =============================================================== */}
          {/* T — CENTERED TEAMS MODAL & COMPLETE SQUAD DRILL-DOWN            */}
          {/* =============================================================== */}
          {activeDrawer === "T" && (
            <motion.div
              key="modal-teams"
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-[96vw] max-w-[1680px] h-[92vh] bg-[#f4f7fc] text-[#0f2147] border border-slate-300 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-[#102759] text-white shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedTeamDetail && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTeamDetail(null);
                        setEditingPurseTeamId(null);
                      }}
                      className="p-1.5 rounded-lg bg-blue-900/70 border border-blue-400/35 hover:bg-blue-800 text-blue-100 shrink-0"
                      title="Back to All Teams"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                  <div className="w-9 h-9 rounded-xl bg-blue-600/40 border border-amber-400/45 flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-extrabold text-white truncate">
                      {selectedTeamDetail
                        ? `${selectedTeamDetail.short_name} — ${selectedTeamDetail.name}`
                        : `Tournament Teams (${teams.length})`}
                    </h2>
                    <p className="text-xs text-blue-200/85">
                      {selectedTeamDetail
                        ? "Purchased squad, retained players, purse budget & remaining balance"
                        : "Click any team to view squad, edit purse, or download team PDF"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {selectedTeamDetail ? (
                    <>
                      <div className="inline-flex items-center gap-1 bg-[#0a1a3d] border border-blue-300/35 rounded-lg p-0.5">
                        <button
                          type="button"
                          disabled={!hasPrevTeam || loadingTeamDetail}
                          onClick={() => handleStepTeamDetail(-1)}
                          title={hasPrevTeam ? "Previous Team (← Arrow Key)" : "First team"}
                          aria-label="Previous Team"
                          className="px-2 py-1 rounded-md hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1 transition disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="w-4 h-4" /> Prev
                        </button>
                        <span className="px-2 text-[11px] font-mono font-bold text-amber-300 select-none">
                          {currentTeamDetailIdx + 1}/{teams.length}
                        </span>
                        <button
                          type="button"
                          disabled={!hasNextTeam || loadingTeamDetail}
                          onClick={() => handleStepTeamDetail(1)}
                          title={hasNextTeam ? "Next Team (→ Arrow Key)" : "Last team"}
                          aria-label="Next Team"
                          className="px-2 py-1 rounded-md hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1 transition disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          Next <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={downloadingEntityKey === `team-${selectedTeamDetail.id}`}
                        onClick={() =>
                          handleDownloadTeamPdf(selectedTeamDetail.id, selectedTeamDetail.short_name)
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#0d1f49] hover:bg-[#173575] border border-amber-400/45 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                        title="Download this team's complete details & squad PDF"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {downloadingEntityKey === `team-${selectedTeamDetail.id}`
                          ? "Preparing..."
                          : "Team PDF"}
                      </button>
                    </>
                  ) : (
                    onDownloadPdf && (
                      <>
                        <button
                          type="button"
                          disabled={downloadingPdf === "teams"}
                          onClick={() => onDownloadPdf("teams")}
                          className="px-3 py-1.5 rounded-lg bg-[#0d1f49] hover:bg-[#173575] border border-amber-400/45 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                          title="Download all registered teams organized team-wise as PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {downloadingPdf === "teams" ? "Preparing..." : "All Teams PDF"}
                        </button>
                        <button
                          type="button"
                          disabled={downloadingPdf === "results"}
                          onClick={() => onDownloadPdf("results")}
                          className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 border border-blue-300/40 text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
                          title="Download complete auction results summary PDF"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {downloadingPdf === "results" ? "Preparing..." : "Results PDF"}
                        </button>
                      </>
                    )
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

              {/* Single Smart Search Box for Teams & Owned Players */}
              {!selectedTeamDetail && (
                <div className="px-6 py-3 border-b border-slate-200 bg-white shrink-0">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={teamSearch}
                      onChange={(e) => setTeamSearch(e.target.value)}
                      placeholder="Search by Player Name, Player ID or Team Name"
                      className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#f8fafc] border border-slate-300 text-sm text-[#0f2147] placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-5 bg-[#f8fafc]">
                {loadingTeamDetail ? (
                  <div className="py-16 text-center text-slate-600 font-medium">
                    Loading franchise details...
                  </div>
                ) : selectedTeamDetail ? (
                  <div className="space-y-5">
                    <div className="rounded-2xl bg-[#dbeafe] border-2 border-[#7aa7e8] shadow-md p-5 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-20 h-20 rounded-full bg-white border-2 border-amber-400 p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                          <img
                            src={resolveMediaUrl(selectedTeamDetail.logo) || CRICKET_TEAM_FALLBACK}
                            alt={selectedTeamDetail.short_name}
                            className="w-full h-full object-contain rounded-full"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.src !== CRICKET_TEAM_FALLBACK) {
                                img.src = CRICKET_TEAM_FALLBACK;
                              }
                            }}
                          />
                        </div>
                        <div>
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-xs font-extrabold text-blue-800">
                            {selectedTeamDetail.short_name}
                          </span>
                          <h3 className="font-display text-2xl font-extrabold text-[#0f2147] mt-1">
                            {selectedTeamDetail.name}
                          </h3>
                          {selectedTeamDetail.owner_name && (
                            <p className="text-xs text-slate-600">
                              Owner: {selectedTeamDetail.owner_name}
                              {selectedTeamDetail.city ? ` • ${selectedTeamDetail.city}` : ""}
                            </p>
                          )}
                        </div>
                      </div>

                      {(() => {
                        const liveTeam = teams.find((ts) => ts.team_id === selectedTeamDetail.id);
                        const isEditingThis = editingPurseTeamId === selectedTeamDetail.id;
                        return (
                          <div className="flex flex-col items-end gap-2 w-full lg:w-auto">
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 w-full lg:w-auto">
                              <div className="rounded-xl px-3 py-2.5 text-center bg-slate-50 border border-slate-200">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-center gap-1">
                                  Total Purse
                                  {isAuthorizedOperator && !isEditingThis && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingPurseTeamId(selectedTeamDetail.id);
                                        setPurseDraft(String(Math.round(Number(selectedTeamDetail.total_purse || 0))));
                                      }}
                                      className="text-blue-700 hover:text-blue-900 p-0.5 rounded"
                                      title="Edit Team Purse"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                <div className="font-display text-sm font-extrabold text-[#0f2147] mt-0.5 tabular-nums">
                                  {formatCurrency(selectedTeamDetail.total_purse, sym)}
                                </div>
                              </div>
                              <div className="rounded-xl px-3 py-2.5 text-center bg-slate-50 border border-slate-200">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                  Total Spent
                                </div>
                                <div className="font-display text-sm font-extrabold text-amber-700 mt-0.5 tabular-nums">
                                  {formatCurrency(selectedTeamDetail.amount_spent, sym)}
                                </div>
                              </div>
                              <div className="rounded-xl px-3 py-2.5 text-center bg-emerald-50 border border-emerald-200">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                                  Remaining
                                </div>
                                <div className="font-display text-sm font-extrabold text-emerald-800 mt-0.5 tabular-nums">
                                  {formatCurrency(selectedTeamDetail.remaining_purse, sym)}
                                </div>
                              </div>
                              <div
                                title={
                                  liveTeam
                                    ? `Max safe bid for next player (Reserve for remaining slots: ${formatCurrency(
                                        liveTeam.min_reserve_required,
                                        sym
                                      )})`
                                    : "Max safe bid for next player"
                                }
                                className="rounded-xl px-3 py-2.5 text-center bg-amber-50 border border-amber-300"
                              >
                                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                                  Max Bid
                                </div>
                                <div className="font-display text-sm font-extrabold text-amber-900 mt-0.5 tabular-nums">
                                  {formatCurrency(
                                    liveTeam ? liveTeam.max_bid_allowed : selectedTeamDetail.remaining_purse,
                                    sym
                                  )}
                                </div>
                              </div>
                              <div className="rounded-xl px-3 py-2.5 text-center bg-blue-50 border border-blue-200">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">
                                  Squad
                                </div>
                                <div className="font-display text-sm font-extrabold text-blue-900 mt-0.5 tabular-nums">
                                  {selectedTeamDetail.players_purchased}/
                                  {selectedTeamDetail.squad_size_target}
                                </div>
                              </div>
                            </div>

                            {isAuthorizedOperator && isEditingThis && (
                              <div className="flex flex-wrap items-center gap-2 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 w-full sm:w-auto">
                                <span className="text-xs font-bold text-blue-900">
                                  New Total Purse ({sym}):
                                </span>
                                <input
                                  type="number"
                                  min={Math.round(Number(selectedTeamDetail.amount_spent || 0))}
                                  value={purseDraft}
                                  onChange={(e) => setPurseDraft(e.target.value)}
                                  className="w-36 px-2.5 py-1 rounded-lg bg-white border border-blue-300 text-sm font-bold text-[#0f2147] focus:outline-none focus:border-blue-600"
                                />
                                <button
                                  type="button"
                                  disabled={savingPurse || busy}
                                  onClick={() =>
                                    handleSavePurse(
                                      selectedTeamDetail.id,
                                      selectedTeamDetail.short_name
                                    )
                                  }
                                  className="px-3 py-1 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-50"
                                >
                                  {savingPurse ? "Saving..." : "Save Purse"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingPurseTeamId(null)}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>

                    <div>
                      <h4 className="text-xs font-extrabold uppercase tracking-[0.16em] text-blue-900 mb-3">
                        Squad Players ({selectedTeamDetail.squad?.length || 0})
                      </h4>
                      {!selectedTeamDetail.squad || selectedTeamDetail.squad.length === 0 ? (
                        <div className="rounded-xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-600">
                          No players purchased by this team yet.
                        </div>
                      ) : (
                        <div className={PLAYER_GRID_CLASS}>
                          {selectedTeamDetail.squad.map((p) => (
                            <PlayerCard
                              key={p.id}
                              player={{
                                ...p,
                                auction_status: "SOLD",
                                sold_to_team_short_name: selectedTeamDetail.short_name,
                              }}
                              currencySymbol={sym}
                              theme="light"
                              showBasePrice={false}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {filteredTeamsWithMatches.map(({ team: t, matchedPlayers }, cardIdx) => {
                      const isLeading = highestBidder?.team_id === t.team_id;
                      const isFocused = focusedTeamIdx === cardIdx;
                      const isEditingCard = editingPurseTeamId === t.team_id;
                      return (
                        <div
                          key={t.team_id}
                          onClick={() => {
                            setFocusedTeamIdx(cardIdx);
                            handleOpenTeamDetail(t.team_id);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleOpenTeamDetail(t.team_id);
                            }
                          }}
                          className={`rounded-2xl p-4 text-left transition-all flex flex-col items-center text-center gap-3 cursor-pointer shadow-md ${
                            isFocused
                              ? "bg-[#c7defd] border-2 border-[#163d8a] ring-2 ring-[#163d8a]/40 shadow-lg"
                              : isLeading
                              ? "bg-[#cfe2fe] border-2 border-amber-500 ring-2 ring-amber-300/60"
                              : "bg-[#dbeafe] border-2 border-[#7aa7e8] hover:border-[#163d8a] hover:shadow-lg"
                          }`}
                        >
                          <div className="w-20 h-20 rounded-full bg-white border-2 border-amber-400 p-1.5 flex items-center justify-center overflow-hidden shadow-xs">
                            <SafeThumb
                              src={resolveMediaUrl(t.logo) || CRICKET_TEAM_FALLBACK}
                              alt={t.short_name}
                              className="w-full h-full object-contain rounded-full"
                              fallback={
                                <img
                                  src={CRICKET_TEAM_FALLBACK}
                                  alt={t.short_name}
                                  className="w-full h-full object-contain rounded-full"
                                />
                              }
                            />
                          </div>

                          <div className="min-w-0 w-full">
                            <div className="font-display text-lg font-extrabold tracking-wide text-[#0f2147] truncate">
                              {t.short_name}
                            </div>
                            <div className="text-xs font-medium text-slate-600 truncate">
                              {t.team_name}
                            </div>
                          </div>

                          {matchedPlayers.length > 0 && (
                            <div className="w-full flex flex-wrap justify-center gap-1">
                              {matchedPlayers.slice(0, 3).map((mp) => (
                                <span
                                  key={mp.id}
                                  className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900 truncate max-w-full"
                                >
                                  #{formatPlayerSerial(mp.player_code, mp.id)} {mp.full_name}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="w-full grid grid-cols-3 gap-1.5 p-2 rounded-xl bg-white border border-[#9ec0f0]">
                            <div>
                              <div className="text-[10px] font-bold uppercase text-slate-500">
                                Purse Left
                              </div>
                              <div className="font-display text-xs font-extrabold text-emerald-700 tabular-nums">
                                {formatCurrency(t.remaining_purse, sym)}
                              </div>
                            </div>
                            <div
                              title={`Safe Max Bid for next player (Reserve for remaining slots: ${formatCurrency(
                                t.min_reserve_required,
                                sym
                              )})`}
                              className="px-1 rounded-lg bg-amber-50 border border-amber-300 py-0.5"
                            >
                              <div className="text-[10px] uppercase text-amber-800 font-bold">
                                Max Bid
                              </div>
                              <div className="font-display text-xs font-extrabold text-amber-900 tabular-nums">
                                {formatCurrency(t.max_bid_allowed, sym)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase text-slate-500">
                                Players
                              </div>
                              <div className="font-display text-xs font-extrabold text-[#0f2147] tabular-nums">
                                {t.players_purchased}/{t.squad_size}
                              </div>
                            </div>
                          </div>

                          {isAuthorizedOperator && isEditingCard && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="w-full rounded-xl bg-blue-50 border border-blue-200 p-2 space-y-1.5"
                            >
                              <div className="text-[10px] font-bold uppercase text-blue-900">
                                Total Purse ({sym})
                              </div>
                              <div className="flex items-center gap-1">
                                <input
                                  type="number"
                                  min={Math.round(Number(t.amount_spent || 0))}
                                  value={purseDraft}
                                  onChange={(e) => setPurseDraft(e.target.value)}
                                  className="flex-1 min-w-0 px-2 py-1 rounded bg-white border border-blue-300 text-xs font-bold text-[#0f2147]"
                                />
                                <button
                                  type="button"
                                  disabled={savingPurse || busy}
                                  onClick={() => handleSavePurse(t.team_id, t.short_name)}
                                  className="px-2 py-1 rounded bg-blue-700 text-white text-[11px] font-bold"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingPurseTeamId(null)}
                                  className="px-1.5 py-1 rounded bg-white border border-slate-300 text-slate-600 text-[11px]"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="w-full pt-2 border-t border-slate-200 flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-bold text-blue-700">
                              View Squad →
                            </span>
                            <div className="flex items-center gap-1.5">
                              {isAuthorizedOperator && !isEditingCard && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingPurseTeamId(t.team_id);
                                    setPurseDraft(String(Math.round(Number(t.total_purse || 0))));
                                  }}
                                  title={`Edit ${t.team_name} Purse`}
                                  className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-[11px] font-bold text-blue-800 inline-flex items-center gap-1 transition"
                                >
                                  <Pencil className="w-3 h-3" /> Purse
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={downloadingEntityKey === `team-${t.team_id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadTeamPdf(t.team_id, t.short_name);
                                }}
                                title={`Download ${t.team_name} PDF`}
                                className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[11px] font-bold text-[#0f2147] inline-flex items-center gap-1 transition disabled:opacity-50"
                              >
                                <Download className="w-3 h-3 text-blue-700" />
                                {downloadingEntityKey === `team-${t.team_id}` ? "..." : "PDF"}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    {filteredTeamsWithMatches.length === 0 && (
                      <div className="col-span-full py-12 text-center text-slate-500 text-sm">
                        {teamSearch.trim()
                          ? "No teams or players found matching your search."
                          : "No approved teams registered yet."}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* =============================================================== */}
          {/* R — RETENTION TEAMS & RETAINED / PRE-PURCHASED PLAYERS MODAL    */}
          {/* =============================================================== */}
          {activeDrawer === "R" && (
            <motion.div
              key="modal-retentions"
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-[96vw] max-w-[1680px] h-[92vh] bg-[#f8fafc] text-[#0f2147] border border-slate-300 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-[#102759] text-white shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  {selectedRetentionGroup && (
                    <button
                      type="button"
                      onClick={() => setSelectedRetentionTeamId(null)}
                      className="p-1.5 rounded-lg bg-blue-900/70 border border-blue-400/35 hover:bg-blue-800 text-blue-100 shrink-0"
                      title="Back to Retention Teams"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}
                  <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/60 flex items-center justify-center shrink-0">
                    <Star className="w-5 h-5 text-amber-300" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-extrabold text-white truncate">
                      {selectedRetentionGroup
                        ? `${selectedRetentionGroup.team.short_name} — ${selectedRetentionGroup.team.team_name} (Retained Players)`
                        : `Retention Teams & Players (${retentionTeamsWithPlayers.length} Teams)`}
                    </h2>
                    <p className="text-xs text-blue-200/85">
                      {selectedRetentionGroup
                        ? "Pre-auction retained players bought by this franchise • Use ← / → arrow keys to switch teams"
                        : "Select any team to view its retained players • Use ← / → arrow keys to move between teams"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {selectedRetentionGroup ? (
                    <div className="inline-flex items-center gap-1 bg-[#0a1a3d] border border-blue-300/35 rounded-lg p-0.5">
                      <button
                        type="button"
                        disabled={!hasPrevRetentionTeam}
                        onClick={() => handleStepRetentionTeam(-1)}
                        title={hasPrevRetentionTeam ? "Previous Team (← Arrow Key)" : "First team"}
                        aria-label="Previous Retention Team"
                        className="px-2.5 py-1 rounded-md hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1 transition disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-4 h-4" /> Prev
                      </button>
                      <span className="px-2 text-[11px] font-mono font-bold text-amber-300 select-none">
                        {selectedRetentionIdx + 1}/{visibleRetentionTeams.length}
                      </span>
                      <button
                        type="button"
                        disabled={!hasNextRetentionTeam}
                        onClick={() => handleStepRetentionTeam(1)}
                        title={hasNextRetentionTeam ? "Next Team (→ Arrow Key)" : "Last team"}
                        aria-label="Next Retention Team"
                        className="px-2.5 py-1 rounded-md hover:bg-blue-800 text-white text-xs font-bold inline-flex items-center gap-1 transition disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        Next <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    retentionTeamsWithPlayers.length > 0 && (
                      <div className="inline-flex items-center gap-1 bg-[#0a1a3d] border border-blue-300/35 rounded-lg p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAllRetentionTeams(false);
                            setFocusedRetentionIdx(null);
                          }}
                          className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                            !showAllRetentionTeams
                              ? "bg-amber-400 text-slate-950"
                              : "text-blue-100 hover:bg-blue-800"
                          }`}
                        >
                          Retention Teams ({retentionTeamsWithPlayers.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAllRetentionTeams(true);
                            setFocusedRetentionIdx(null);
                          }}
                          className={`px-2.5 py-1 rounded-md text-xs font-bold transition ${
                            showAllRetentionTeams
                              ? "bg-amber-400 text-slate-950"
                              : "text-blue-100 hover:bg-blue-800"
                          }`}
                        >
                          All Teams ({allRetentionTeamGroups.length})
                        </button>
                      </div>
                    )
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

              <div className="flex-1 overflow-y-auto p-5 bg-[#f8fafc]">
                {selectedRetentionGroup ? (
                  <div className="space-y-5">
                    <div className="rounded-2xl bg-[#dbeafe] border-2 border-[#7aa7e8] shadow-md p-5 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="w-20 h-20 rounded-full bg-white border-2 border-amber-400 p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                          <img
                            src={
                              resolveMediaUrl(selectedRetentionGroup.team.logo) ||
                              CRICKET_TEAM_FALLBACK
                            }
                            alt={selectedRetentionGroup.team.short_name}
                            className="w-full h-full object-contain rounded-full"
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.src !== CRICKET_TEAM_FALLBACK) {
                                img.src = CRICKET_TEAM_FALLBACK;
                              }
                            }}
                          />
                        </div>
                        <div>
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-xs font-extrabold text-amber-900">
                            {selectedRetentionGroup.team.short_name} • RETENTIONS
                          </span>
                          <h3 className="font-display text-2xl font-extrabold text-[#0f2147] mt-1">
                            {selectedRetentionGroup.team.team_name}
                          </h3>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2.5 w-full sm:w-auto">
                        <div className="rounded-xl px-4 py-2.5 text-center bg-white border border-[#9ec0f0]">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Retained
                          </div>
                          <div className="font-display text-base font-extrabold text-[#163d8a] mt-0.5 tabular-nums">
                            {selectedRetentionGroup.retained.length}
                          </div>
                        </div>
                        <div className="rounded-xl px-4 py-2.5 text-center bg-white border border-[#9ec0f0]">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Retention Spend
                          </div>
                          <div className="font-display text-base font-extrabold text-amber-700 mt-0.5 tabular-nums">
                            {formatCurrency(selectedRetentionGroup.retainedSpend, sym)}
                          </div>
                        </div>
                        <div className="rounded-xl px-4 py-2.5 text-center bg-white border border-[#9ec0f0]">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            Purse Left
                          </div>
                          <div className="font-display text-base font-extrabold text-emerald-700 mt-0.5 tabular-nums">
                            {formatCurrency(selectedRetentionGroup.team.remaining_purse, sym)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-extrabold uppercase tracking-[0.16em] text-blue-900 mb-3">
                        Retained / Pre-Purchased Players ({selectedRetentionGroup.retained.length})
                      </h4>
                      {selectedRetentionGroup.retained.length === 0 ? (
                        <div className="rounded-2xl bg-[#dbeafe] border-2 border-[#7aa7e8] p-8 text-center text-sm font-medium text-[#1e3a6e]">
                          No retained / pre-purchased players for{" "}
                          {selectedRetentionGroup.team.team_name}.
                        </div>
                      ) : (
                        <div className={PLAYER_GRID_CLASS}>
                          {selectedRetentionGroup.retained.map((p) => (
                            <PlayerCard
                              key={p.id}
                              player={{
                                ...p,
                                auction_status: "SOLD",
                                is_pre_purchased: true,
                                sold_to_team_short_name: selectedRetentionGroup.team.short_name,
                              }}
                              currencySymbol={sym}
                              theme="light"
                              showBasePrice={false}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {visibleRetentionTeams.map(({ team: t, retained, retainedSpend }, cardIdx) => {
                      const isFocused = focusedRetentionIdx === cardIdx;
                      return (
                        <div
                          key={t.team_id}
                          onClick={() => {
                            setFocusedRetentionIdx(cardIdx);
                            setSelectedRetentionTeamId(t.team_id);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedRetentionTeamId(t.team_id);
                            }
                          }}
                          className={`rounded-2xl p-4 text-left transition-all flex flex-col items-center text-center gap-3 cursor-pointer shadow-md ${
                            isFocused
                              ? "bg-[#c7defd] border-2 border-[#163d8a] ring-2 ring-[#163d8a]/40 shadow-lg"
                              : "bg-[#dbeafe] border-2 border-[#7aa7e8] hover:border-[#163d8a] hover:shadow-lg"
                          }`}
                        >
                          <div className="w-20 h-20 rounded-full bg-white border-2 border-amber-400 p-1.5 flex items-center justify-center overflow-hidden shadow-xs">
                            <SafeThumb
                              src={resolveMediaUrl(t.logo) || CRICKET_TEAM_FALLBACK}
                              alt={t.short_name}
                              className="w-full h-full object-contain rounded-full"
                              fallback={
                                <img
                                  src={CRICKET_TEAM_FALLBACK}
                                  alt={t.short_name}
                                  className="w-full h-full object-contain rounded-full"
                                />
                              }
                            />
                          </div>

                          <div className="min-w-0 w-full">
                            <div className="font-display text-lg font-extrabold tracking-wide text-[#0f2147] truncate">
                              {t.short_name}
                            </div>
                            <div className="text-xs font-medium text-slate-600 truncate">
                              {t.team_name}
                            </div>
                          </div>

                          <div className="w-full grid grid-cols-2 gap-1.5 p-2 rounded-xl bg-white border border-[#9ec0f0]">
                            <div>
                              <div className="text-[10px] font-bold uppercase text-slate-500">
                                Retained
                              </div>
                              <div className="font-display text-sm font-extrabold text-[#163d8a] tabular-nums">
                                {retained.length} {retained.length === 1 ? "Player" : "Players"}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold uppercase text-slate-500">
                                Spend
                              </div>
                              <div className="font-display text-sm font-extrabold text-amber-700 tabular-nums">
                                {formatCurrency(retainedSpend, sym)}
                              </div>
                            </div>
                          </div>

                          {retained.length > 0 && (
                            <div className="w-full flex flex-wrap justify-center gap-1">
                              {retained.slice(0, 3).map((rp) => (
                                <span
                                  key={rp.id}
                                  className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900 truncate max-w-full"
                                >
                                  {rp.full_name} ({formatCurrency(rp.sold_price, sym)})
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="w-full pt-2 border-t border-[#9ec0f0] flex items-center justify-center">
                            <span className="text-[11px] font-bold text-[#163d8a]">
                              View Retained Players →
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    {visibleRetentionTeams.length === 0 && (
                      <div className="col-span-full py-12 text-center text-slate-500 text-sm">
                        No teams available yet.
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
              initial={{ opacity: 0, scale: 0.97, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 10 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-[96vw] max-w-[1680px] h-[92vh] bg-[#f4f7fc] text-[#0f2147] border border-slate-300 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-[#102759] text-white shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/40 border border-amber-400/45 flex items-center justify-center">
                    <Users className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                      Tournament Players Pool
                    </h2>
                    <p className="text-xs text-blue-200/85">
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

              {/* 4 Interactive Category Filter & Dynamic Summary Cards (Light Theme) */}
              <div className="px-6 pt-4 pb-3 border-b border-slate-200 bg-white space-y-3 shrink-0">
                {displaySettings.show_category && (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {categorySummaries.map((cat) => {
                      const isActive = categoryTab === cat.key;
                      const accentText =
                        cat.key === "STAR"
                          ? "text-amber-700"
                          : cat.key === "GOLD"
                          ? "text-yellow-700"
                          : cat.key === "SILVER"
                          ? "text-blue-700"
                          : "text-[#0f2147]";
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() => setCategoryTab(cat.key)}
                          className={`rounded-xl p-3.5 text-left border-2 transition-all ${
                            isActive
                              ? "bg-[#bfdbfe] border-[#163d8a] ring-2 ring-blue-300/70 shadow-sm"
                              : "bg-[#dbeafe] border-[#8ab4ec] hover:border-[#163d8a]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className={`font-display text-sm font-extrabold tracking-wider ${accentText}`}>
                              {cat.title}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-slate-300 text-xs font-bold text-[#0f2147]">
                              {cat.total} Players
                            </span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                            {displaySettings.show_base_price ? (
                              <div>
                                <div className="text-slate-500">Avg Base</div>
                                <div className="font-display font-bold text-[#0f2147]">
                                  {formatCurrency(cat.avgBase, sym)}
                                </div>
                              </div>
                            ) : (
                              <div>
                                <div className="text-slate-500">Total Pool</div>
                                <div className="font-display font-bold text-[#0f2147]">
                                  {cat.total}
                                </div>
                              </div>
                            )}
                            <div className="text-right">
                              <div className="text-slate-500">Remaining</div>
                              <div className="font-display font-bold text-blue-700">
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
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={playerSearch}
                      onChange={(e) => setPlayerSearch(e.target.value)}
                      placeholder="Search by Player Name, Player ID or Team Name"
                      className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#f8fafc] border border-slate-300 text-sm text-[#0f2147] placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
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
                            ? "bg-[#163d8a] text-white border-[#163d8a]"
                            : "bg-white text-[#0f2147] border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Responsive Player Cards Grid with Distinct Light-Blue Filled Cards */}
              <div className="flex-1 overflow-y-auto p-5 bg-[#f8fafc]">
                {filteredPlayers.length === 0 ? (
                  <div className="py-16 text-center text-slate-500 text-sm">
                    No players found matching your current filter.
                  </div>
                ) : (
                  <div className={PLAYER_GRID_CLASS}>
                    {filteredPlayers.map((p) => {
                      const isCurrent = p.id === currentPlayer?.id;
                      const actionNode = isAuthorizedOperator ? (
                        p.auction_status === "SOLD" || isCurrent ? null : p.auction_status ===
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
                            className="w-full px-2.5 py-1.5 rounded-lg bg-amber-100 border border-amber-300 hover:bg-amber-200 text-amber-900 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" /> Re-Auction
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
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#163d8a] hover:bg-[#102e6b] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <Play className="w-3.5 h-3.5" /> Present on Block
                          </button>
                        )
                      ) : null;

                      return (
                        <PlayerCard
                          key={p.id}
                          player={p}
                          currencySymbol={sym}
                          theme="light"
                          highlighted={isCurrent}
                          showSerial={displaySettings.show_serial_number}
                          showCategory={displaySettings.show_category}
                          showRole={displaySettings.show_role}
                          showBasePrice={displaySettings.show_base_price}
                          actions={actionNode}
                        />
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
              className="w-full max-w-lg h-full bg-[#0c1e46] text-white border-l border-blue-400/30 shadow-2xl flex flex-col"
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
                    {!isLive && (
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
                    )}
                    <button
                      type="button"
                      disabled={busy || state.session.status === "COMPLETED"}
                      onClick={onRequestConfirmEnd}
                      className={`${
                        isLive ? "col-span-2" : ""
                      } px-3 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40`}
                    >
                      <Power className="w-4 h-4" /> End Auction
                    </button>
                  </div>
                  {state.tournament.is_demo && onRequestConfirmResetDemo && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onRequestConfirmResetDemo}
                      className="w-full px-3 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-40"
                    >
                      <RotateCcw className="w-4 h-4" /> Reset Demo to Fresh Start
                    </button>
                  )}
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

                  <button
                    type="button"
                    disabled={!selectedTeamCanBid}
                    onClick={onPlaceBid}
                    className="w-full px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                  >
                    <Gavel className="w-3.5 h-3.5" /> Bid {formatCurrency(targetBidAmount, sym)}
                    {selectedTeam ? ` (${selectedTeam.short_name})` : ""}
                  </button>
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
                          disabled={downloadingPdf === "teams"}
                          onClick={() => onDownloadPdf("teams")}
                          className="w-full px-3 py-2.5 rounded-xl bg-[#09183a] hover:bg-blue-900 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <Download className="w-4 h-4 text-amber-300" />
                          {downloadingPdf === "teams"
                            ? "Preparing All Teams PDF..."
                            : "Download All Teams PDF"}
                        </button>
                        <button
                          type="button"
                          disabled={downloadingPdf === "results"}
                          onClick={() => onDownloadPdf("results")}
                          className="w-full px-3 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 border border-blue-300/40 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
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
                        R / MB
                      </kbd>{" "}
                      Instant Team Bid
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
                      Confirm / Raise Bid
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
