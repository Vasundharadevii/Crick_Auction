import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Trophy,
  Radio,
  WifiOff,
  Gavel,
  SkipForward,
  CheckCircle2,
  XCircle,
  FastForward,
  RefreshCw,
  Undo2,
  Power,
  Play,
  Plus,
  Minus,
  Users,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  Copy,
  Check,
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Keyboard,
  Clock,
  Shield,
  MapPin,
} from "lucide-react";
import stadiumBg from "../assets/stadium-arena-bg.jpg";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { useAuctionSocket } from "../hooks/useAuctionSocket";
import { Player } from "../types";
import { ConfirmModal } from "../components/ConfirmModal";
import { AuctionQuickDrawers, QuickDrawerType } from "../components/auction/AuctionQuickDrawers";

const SafeImage: React.FC<{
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

export const LiveAuctionPage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { state, setState, connected, loading, error, refreshState } =
    useAuctionSocket(tournamentId);

  const isAuthorizedOperator = Boolean(
    user && ["ADMIN", "ORGANIZER", "OPERATOR"].includes(user.role)
  );
  const forcedPublic =
    searchParams.get("view") === "public" ||
    (location.pathname.endsWith("/display") && !isAuthorizedOperator);

  const [hideControls, setHideControls] = useState<boolean>(
    searchParams.get("view") === "public" || location.pathname.endsWith("/display")
  );
  const showOperatorControls = isAuthorizedOperator && !forcedPublic && !hideControls;

  const [selectedTeamIndex, setSelectedTeamIndex] = useState<number>(0);
  const [exactBidInput, setExactBidInput] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<QuickDrawerType>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Keyboard short-name quick search state (e.g. typing "CSK" or "RCB")
  const [teamSearchBuffer, setTeamSearchBuffer] = useState<string>("");
  const [teamSearchMatchedName, setTeamSearchMatchedName] = useState<string>("");
  const searchClearTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const busyRef = useRef<boolean>(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    variant: "danger" | "gold" | "primary";
    action: () => Promise<void>;
  } | null>(null);

  const teamButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    if (location.pathname.endsWith("/operator")) {
      setHideControls(false);
    } else if (searchParams.get("view") === "public") {
      setHideControls(true);
    }
  }, [location.pathname, searchParams]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const fetchRoster = useCallback(async () => {
    if (!tournamentId) return;
    try {
      const pRes = await api.get<Player[]>(`/players/?tournament=${tournamentId}`);
      setPlayers(pRes.data);
    } catch {
      // non-fatal
    }
  }, [tournamentId]);

  useEffect(() => {
    fetchRoster();
  }, [fetchRoster, state?.session.updated_at]);

  const teams = state?.teams || [];
  useEffect(() => {
    if (teams.length > 0 && selectedTeamIndex >= teams.length) {
      setSelectedTeamIndex(0);
    }
  }, [teams.length, selectedTeamIndex]);

  useEffect(() => {
    const el = teamButtonRefs.current[selectedTeamIndex];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [selectedTeamIndex]);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setNotice(null), 3800);
  }, []);

  const runAction = useCallback(
    async (endpoint: string, payload: Record<string, any> = {}, okMsg?: string) => {
      if (!tournamentId || busyRef.current) return;
      busyRef.current = true;
      setBusy(true);
      try {
        const res = await api.post(`/auction/${tournamentId}/${endpoint}/`, payload);
        setState(res.data);
        if (okMsg) showToast("ok", okMsg);
      } catch (err: any) {
        showToast("err", extractErrorMessage(err, "Action failed."));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [tournamentId, setState, showToast]
  );

  // Match team dynamically by typed short name (exact > prefix > substring > team name prefix)
  const findTeamIndexByQuery = useCallback(
    (rawQuery: string): number => {
      const q = rawQuery.trim().toUpperCase();
      if (!q || teams.length === 0) return -1;

      const exactIdx = teams.findIndex((t) => t.short_name.toUpperCase() === q);
      if (exactIdx !== -1) return exactIdx;

      const prefixIdx = teams.findIndex((t) => t.short_name.toUpperCase().startsWith(q));
      if (prefixIdx !== -1) return prefixIdx;

      const containsIdx = teams.findIndex((t) => t.short_name.toUpperCase().includes(q));
      if (containsIdx !== -1) return containsIdx;

      return teams.findIndex((t) => t.team_name.toUpperCase().startsWith(q));
    },
    [teams]
  );

  const resetSearchBufferSoon = useCallback(() => {
    if (searchClearTimerRef.current) window.clearTimeout(searchClearTimerRef.current);
    searchClearTimerRef.current = window.setTimeout(() => {
      setTeamSearchBuffer("");
      setTeamSearchMatchedName("");
    }, 1500);
  }, []);

  const currentPlayer = state?.current_player || null;
  const highestBidder = state?.highest_bidder || null;
  const session = state?.session || null;
  const settings = state?.settings || null;
  const sym = state?.tournament?.currency_symbol || "₹";
  const tournamentIncrement = Math.max(1, Math.round(Number(settings?.min_bid_increment || 1000)));
  const selectedTeam = teams[selectedTeamIndex] || null;
  const isLive = session?.status === "LIVE";

  const openConfirmSold = useCallback(() => {
    if (!currentPlayer || !highestBidder || !session) return;
    setConfirmState({
      open: true,
      title: "Confirm SOLD",
      message: `Sell ${currentPlayer.full_name} to ${highestBidder.short_name} (${highestBidder.team_name}) for ${formatCurrency(
        session.current_bid,
        sym
      )}?`,
      confirmLabel: "Confirm SOLD",
      variant: "gold",
      action: async () => {
        setConfirmState(null);
        await runAction(
          "sold",
          {},
          `SOLD! ${currentPlayer.full_name} → ${highestBidder.short_name}`
        );
      },
    });
  }, [currentPlayer, highestBidder, session, sym, runAction]);

  // Up Arrow / Increase Bid by tournament-configured increment
  const handleBidUpAction = useCallback(() => {
    if (!showOperatorControls || busyRef.current || !session) return;
    if (!currentPlayer) {
      showToast("err", "No player on stage. Click Next Player or press Enter.");
      return;
    }

    if (!highestBidder || session.current_bid <= 0) {
      if (!selectedTeam) {
        showToast("err", "Select a team first using Left/Right arrows or team short name.");
        return;
      }
      runAction(
        "bid",
        { team_id: selectedTeam.team_id, amount: currentPlayer.base_price },
        `${selectedTeam.short_name} opens at ${formatCurrency(currentPlayer.base_price, sym)}`
      );
      return;
    }

    if (selectedTeam && selectedTeam.team_id !== highestBidder.team_id) {
      const nextAmt = session.current_bid + tournamentIncrement;
      runAction(
        "bid",
        { team_id: selectedTeam.team_id, amount: nextAmt },
        `${selectedTeam.short_name} bid ${formatCurrency(nextAmt, sym)}`
      );
      return;
    }

    runAction(
      "adjust-bid",
      { direction: "UP" },
      `Bid increased to ${formatCurrency(session.current_bid + tournamentIncrement, sym)}`
    );
  }, [
    showOperatorControls,
    session,
    currentPlayer,
    highestBidder,
    selectedTeam,
    tournamentIncrement,
    sym,
    runAction,
    showToast,
  ]);

  // Down Arrow / Decrease Bid by tournament-configured increment (never below base price)
  const handleBidDownAction = useCallback(() => {
    if (!showOperatorControls || busyRef.current || !session) return;
    if (!currentPlayer || !highestBidder || session.current_bid <= 0) {
      showToast("err", "No active bid to decrease.");
      return;
    }
    if (session.current_bid <= currentPlayer.base_price) {
      showToast(
        "err",
        `Bid cannot go below base price (${formatCurrency(currentPlayer.base_price, sym)}).`
      );
      return;
    }
    runAction(
      "adjust-bid",
      { direction: "DOWN" },
      `Bid decreased by ${formatCurrency(tournamentIncrement, sym)}`
    );
  }, [
    showOperatorControls,
    session,
    currentPlayer,
    highestBidder,
    tournamentIncrement,
    sym,
    runAction,
    showToast,
  ]);

  // Full Operator Keyboard Controller
  useEffect(() => {
    if (!showOperatorControls) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (confirmState?.open) {
          e.preventDefault();
          setConfirmState(null);
          return;
        }
        if (activeDrawer) {
          e.preventDefault();
          setActiveDrawer(null);
          return;
        }
        if (teamSearchBuffer) {
          e.preventDefault();
          setTeamSearchBuffer("");
          setTeamSearchMatchedName("");
        }
        return;
      }

      if (confirmState?.open) {
        if (e.key === "Enter") {
          e.preventDefault();
          confirmState.action();
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable ||
        Boolean(activeDrawer)
      ) {
        return;
      }

      if (e.ctrlKey || e.altKey || e.metaKey) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (teams.length > 0) {
          setTeamSearchBuffer("");
          setTeamSearchMatchedName("");
          setSelectedTeamIndex((prev) => (prev - 1 + teams.length) % teams.length);
        }
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (teams.length > 0) {
          setTeamSearchBuffer("");
          setTeamSearchMatchedName("");
          setSelectedTeamIndex((prev) => (prev + 1) % teams.length);
        }
        return;
      }

      if (e.key === "ArrowUp") {
        e.preventDefault();
        handleBidUpAction();
        return;
      }

      if (e.key === "ArrowDown") {
        e.preventDefault();
        handleBidDownAction();
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        if (busyRef.current) return;
        if (!currentPlayer) {
          if (isLive) {
            runAction("next-player", {}, "Next player loaded");
          }
          return;
        }
        if (!highestBidder || (session && session.current_bid <= 0)) {
          handleBidUpAction();
          return;
        }
        if (selectedTeam && selectedTeam.team_id !== highestBidder.team_id) {
          handleBidUpAction();
          return;
        }
        openConfirmSold();
        return;
      }

      if (e.key === "Backspace" && teamSearchBuffer.length > 0) {
        e.preventDefault();
        const nextBuf = teamSearchBuffer.slice(0, -1);
        setTeamSearchBuffer(nextBuf);
        if (nextBuf) {
          const idx = findTeamIndexByQuery(nextBuf);
          if (idx !== -1) {
            setSelectedTeamIndex(idx);
            setTeamSearchMatchedName(teams[idx].team_name);
          } else {
            setTeamSearchMatchedName("");
          }
          resetSearchBufferSoon();
        } else {
          setTeamSearchMatchedName("");
        }
        return;
      }

      if (e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key) && teams.length > 0) {
        e.preventDefault();
        const nextChar = e.key.toUpperCase();
        const combined = (teamSearchBuffer + nextChar).slice(0, 8);
        let matchIdx = findTeamIndexByQuery(combined);
        let effectiveQuery = combined;

        if (matchIdx === -1 && teamSearchBuffer.length > 0) {
          const singleIdx = findTeamIndexByQuery(nextChar);
          if (singleIdx !== -1) {
            matchIdx = singleIdx;
            effectiveQuery = nextChar;
          }
        }

        setTeamSearchBuffer(effectiveQuery);
        if (matchIdx !== -1) {
          setSelectedTeamIndex(matchIdx);
          setTeamSearchMatchedName(teams[matchIdx].team_name);
        } else {
          setTeamSearchMatchedName("");
        }
        resetSearchBufferSoon();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    showOperatorControls,
    confirmState,
    activeDrawer,
    teams,
    teamSearchBuffer,
    currentPlayer,
    highestBidder,
    selectedTeam,
    session,
    isLive,
    handleBidUpAction,
    handleBidDownAction,
    openConfirmSold,
    runAction,
    findTeamIndexByQuery,
    resetSearchBufferSoon,
  ]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const copyPublicDisplayLink = () => {
    const url = `${window.location.origin}/auction/${tournamentId}/display?view=public`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  if (loading && !state) {
    return (
      <div
        className="min-h-screen ipl-arena-root relative flex flex-col items-center justify-center p-6 text-sky-50"
        style={{ backgroundImage: `url(${stadiumBg})` }}
      >
        <div className="absolute inset-0 ipl-arena-overlay" />
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-12 h-12 rounded-full border-4 border-sky-400/25 border-t-cyan-400 animate-spin" />
          <p className="mt-4 font-display text-lg font-semibold tracking-wide text-sky-100">
            Connecting to Live Auction Broadcast...
          </p>
        </div>
      </div>
    );
  }

  if (error || !state || !session || !settings) {
    return (
      <div
        className="min-h-screen ipl-arena-root relative flex flex-col items-center justify-center p-6 text-center text-white"
        style={{ backgroundImage: `url(${stadiumBg})` }}
      >
        <div className="absolute inset-0 ipl-arena-overlay" />
        <div className="relative z-10 ipl-glass-panel rounded-2xl p-8 max-w-md w-full">
          <AlertCircle className="w-11 h-11 text-rose-400 mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-white">Auction Unavailable</h1>
          <p className="mt-2 text-sm text-sky-200/80">{error || "Tournament not found."}</p>
          <button
            onClick={() => refreshState()}
            className="mt-5 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const { tournament, counts, current_player_bids } = state;
  const tournamentLogo = resolveMediaUrl(tournament.logo);
  const playerPhoto = resolveMediaUrl(currentPlayer?.photo);

  const showSoldOverlay = session.last_action_type === "SOLD" && !currentPlayer;
  const showUnsoldOverlay = session.last_action_type === "UNSOLD" && !currentPlayer;

  // Featured team on the LEFT panel: Leading bidder if active, otherwise selected team preview
  const featuredTeam = highestBidder || (showOperatorControls ? selectedTeam : null);
  const featuredPursePct = featuredTeam
    ? Math.max(
        0,
        Math.min(100, Math.round((featuredTeam.remaining_purse / Math.max(1, featuredTeam.total_purse)) * 100))
      )
    : 0;

  const hasCareerStats = Boolean(
    currentPlayer &&
      (currentPlayer.matches > 0 ||
        currentPlayer.runs > 0 ||
        currentPlayer.wickets > 0 ||
        currentPlayer.experience_years > 0)
  );

  const targetBidAmount = (() => {
    if (!currentPlayer) return 0;
    const parsedExact = Number(exactBidInput);
    if (exactBidInput.trim() !== "" && !Number.isNaN(parsedExact) && parsedExact > 0) {
      return parsedExact;
    }
    if (!highestBidder || session.current_bid <= 0) {
      return currentPlayer.base_price;
    }
    return session.current_bid + tournamentIncrement;
  })();

  const selectedTeamCanBid = Boolean(
    currentPlayer &&
      selectedTeam &&
      highestBidder?.team_id !== selectedTeam.team_id &&
      targetBidAmount <= selectedTeam.max_bid_allowed &&
      selectedTeam.players_purchased < selectedTeam.max_squad_size &&
      !busy
  );

  const handlePlaceBidForSelected = () => {
    if (!selectedTeam || !currentPlayer) return;
    setExactBidInput("");
    runAction(
      "bid",
      { team_id: selectedTeam.team_id, amount: targetBidAmount },
      `${selectedTeam.short_name} bid ${formatCurrency(targetBidAmount, sym)}`
    );
  };

  return (
    <div
      className="min-h-screen lg:h-screen w-full ipl-arena-root relative flex flex-col justify-between text-white overflow-x-hidden lg:overflow-hidden"
      style={{ backgroundImage: `url(${stadiumBg})` }}
    >
      {/* Cinematic Midnight-Blue Night Stadium Overlay */}
      <div className="pointer-events-none fixed inset-0 ipl-arena-overlay" />

      {/* ===================================================================== */}
      {/* TOP BROADCAST HEADER                                                  */}
      {/* ===================================================================== */}
      <header className="relative z-20 ipl-glass-header shrink-0">
        <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 xl:px-8 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
          {/* Left: Tournament Branding & Main Championship Heading */}
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            {isAuthorizedOperator && !forcedPublic && (
              <Link
                to={`/dashboard/tournaments/${tournament.id}`}
                className="p-2 rounded-lg border border-sky-400/25 bg-blue-950/70 hover:bg-blue-900/80 text-sky-200 transition shrink-0"
                title="Back to Tournament Management"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
            )}

            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-br from-blue-600/40 to-blue-950/90 border border-sky-400/40 flex items-center justify-center overflow-hidden shrink-0 shadow-[0_0_20px_rgba(37,99,235,0.3)]">
              <SafeImage
                src={tournamentLogo}
                alt={tournament.name}
                className="w-full h-full object-cover"
                fallback={<Trophy className="w-6 h-6 text-sky-300" />}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg sm:text-2xl xl:text-[1.75rem] font-extrabold uppercase tracking-wide bg-gradient-to-r from-white via-sky-100 to-cyan-200 bg-clip-text text-transparent truncate leading-tight">
                  {tournament.name}
                </h1>
              </div>
              <div className="flex items-center gap-2 text-[11px] sm:text-xs font-medium text-sky-200/75 mt-0.5 whitespace-nowrap overflow-hidden">
                <span className="uppercase tracking-wider text-sky-300 font-semibold shrink-0">
                  {tournament.season}
                </span>
                {(tournament.venue || tournament.location) && (
                  <>
                    <span className="text-sky-500/50 shrink-0">•</span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin className="w-3 h-3 text-cyan-400 shrink-0" />
                      <span className="truncate">{tournament.venue || tournament.location}</span>
                    </span>
                  </>
                )}
                <span className="hidden 2xl:inline text-sky-500/50 shrink-0">•</span>
                <span className="hidden 2xl:inline shrink-0">
                  Base{" "}
                  <strong className="text-white">
                    {formatCurrency(settings.default_base_price, sym)}
                  </strong>
                </span>
                <span className="hidden 2xl:inline text-sky-500/50 shrink-0">•</span>
                <span className="hidden 2xl:inline shrink-0">
                  Step{" "}
                  <strong className="text-cyan-300">
                    +{formatCurrency(tournamentIncrement, sym)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {/* Right: Live Status, Progress, Timer (if active), & Navigation */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Live / Sync Status Pill */}
            <span
              title={connected ? "Real-time broadcast sync active" : "Reconnecting..."}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-widest border ${
                isLive
                  ? "bg-blue-600/30 text-cyan-200 border-cyan-400/50 shadow-[0_0_16px_rgba(34,211,238,0.22)]"
                  : "bg-slate-900/75 text-sky-200/80 border-sky-400/25"
              }`}
            >
              {connected ? (
                <Radio
                  className={`w-3.5 h-3.5 ${
                    isLive ? "text-cyan-300 animate-pulse" : "text-sky-400"
                  }`}
                />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-300" />
              )}
              {isLive ? "LIVE AUCTION" : session.status.replace("_", " ")}
            </span>

            {/* Show timer pill ONLY if a server-driven timer is actively running */}
            {session.timer_running && session.timer_seconds_remaining > 0 && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-950/85 border border-cyan-400/45 text-cyan-200 font-mono text-xs font-bold">
                <Clock className="w-3.5 h-3.5 text-cyan-300" />
                {session.timer_seconds_remaining}s
              </span>
            )}

            {/* Round & Auction Progress Pill */}
            <div className="hidden xl:flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-blue-950/75 border border-sky-400/25 text-xs font-semibold text-sky-100">
              <span className="text-sky-300 font-bold">ROUND {session.current_round}</span>
              <span className="text-sky-500/40">|</span>
              <span>
                Sold <strong className="text-cyan-300">{counts.sold_count}</strong>/
                {counts.total_players}
              </span>
              <span className="text-sky-500/40">|</span>
              <span>
                Remaining <strong className="text-white">{counts.remaining_count}</strong>
              </span>
            </div>

            {isAuthorizedOperator && !forcedPublic && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveDrawer("P")}
                  title="Open Tournament Players List"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-400/30 bg-blue-950/75 hover:bg-blue-900/80 text-xs font-semibold text-sky-100 transition"
                >
                  <Users className="w-3.5 h-3.5 text-cyan-300" />
                  <span className="hidden sm:inline">Players ({counts.remaining_count})</span>
                </button>
                <button
                  type="button"
                  onClick={copyPublicDisplayLink}
                  title="Copy public broadcast viewer link"
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-400/25 bg-blue-950/70 hover:bg-blue-900/80 text-xs font-semibold text-sky-100 transition"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-cyan-300" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-sky-300" /> Share
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setHideControls((v) => !v)}
                  title={hideControls ? "Show operator controls" : "Switch to clean broadcast view"}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-400/40 bg-blue-600/25 hover:bg-blue-600/40 text-xs font-semibold text-cyan-100 transition"
                >
                  {hideControls ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {hideControls ? "Controls" : "Broadcast View"}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Toggle fullscreen"
              className="p-2 rounded-lg border border-sky-400/25 bg-blue-950/70 hover:bg-blue-900/80 text-sky-100 transition"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Subtle Floating Toast Feedback */}
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-20 right-5 z-50"
          >
            <div
              className={`px-4 py-2.5 rounded-xl shadow-2xl border backdrop-blur-md text-sm font-semibold flex items-center gap-2 ${
                notice.type === "ok"
                  ? "bg-[#0a1d42]/95 border-cyan-400/50 text-cyan-100"
                  : "bg-rose-950/95 border-rose-400/50 text-rose-100"
              }`}
            >
              {notice.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 text-cyan-300 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
              )}
              {notice.text}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===================================================================== */}
      {/* MAIN FULL-SCREEN 3-COLUMN IPL BROADCAST STAGE                         */}
      {/* ===================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center overflow-y-auto lg:overflow-hidden">
        <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 xl:px-8 py-3 lg:py-4 h-full flex items-center">
          <AnimatePresence mode="wait">
            {currentPlayer ? (
              <motion.div
                key={currentPlayer.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.24 }}
                className="w-full grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-6 items-stretch"
              >
                {/* --------------------------------------------------------- */}
                {/* LEFT COLUMN — CURRENT BID & BIDDING TEAM INFORMATION      */}
                {/* --------------------------------------------------------- */}
                <section className="lg:col-span-4 order-2 lg:order-1 ipl-glass-panel rounded-2xl p-4 sm:p-5 xl:p-6 flex flex-col justify-between gap-4">
                  {/* Extra-Large Current Bid Spotlight */}
                  <div className="ipl-bid-panel rounded-2xl p-4 sm:p-5 relative overflow-hidden">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">
                        {highestBidder ? "Current Bid" : "Opening Bid"}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-sky-400/35 text-[11px] font-bold text-sky-200">
                        Step +{formatCurrency(tournamentIncrement, sym)}
                      </span>
                    </div>

                    <motion.div
                      key={highestBidder ? session.current_bid : currentPlayer.base_price}
                      initial={{ scale: 1.06, opacity: 0.85 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.2 }}
                      className="mt-2 font-display text-4xl sm:text-5xl xl:text-[3.35rem] font-extrabold tracking-tight text-white leading-none tabular-nums drop-shadow-[0_0_24px_rgba(56,189,248,0.28)]"
                    >
                      {formatCurrency(
                        highestBidder ? session.current_bid : currentPlayer.base_price,
                        sym
                      )}
                    </motion.div>

                    <div className="mt-2.5 flex items-center justify-between text-xs text-sky-200/75 border-t border-sky-400/15 pt-2">
                      <span>Base Price</span>
                      <strong className="text-sky-100 font-bold">
                        {formatCurrency(currentPlayer.base_price, sym)}
                      </strong>
                    </div>
                  </div>

                  {/* Leading / Active Bidding Team Card */}
                  <div className="flex-1 flex flex-col justify-between gap-3 rounded-2xl bg-[#07142e]/75 border border-sky-400/20 p-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-sky-300/90">
                          {highestBidder ? "Leading Franchise" : "Bidding Franchise"}
                        </span>
                        {highestBidder && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-400/40 text-[10px] font-extrabold uppercase tracking-wider text-cyan-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 animate-pulse" />
                            Highest Bid
                          </span>
                        )}
                      </div>

                      {featuredTeam ? (
                        <>
                          <div className="flex items-center gap-3.5">
                            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-blue-900/90 to-[#050d20] border-2 border-cyan-400/50 p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-[0_0_20px_rgba(37,99,235,0.3)]">
                              <SafeImage
                                src={resolveMediaUrl(featuredTeam.logo)}
                                alt={featuredTeam.team_name}
                                className="w-full h-full object-cover rounded-xl"
                                fallback={
                                  <span className="font-display text-lg font-extrabold text-cyan-200">
                                    {featuredTeam.short_name}
                                  </span>
                                }
                              />
                            </div>
                            <div className="min-w-0">
                              <span className="inline-block px-2 py-0.5 rounded bg-blue-600/35 border border-sky-400/35 text-[11px] font-extrabold tracking-widest text-cyan-200 uppercase">
                                {featuredTeam.short_name}
                              </span>
                              <h3 className="mt-1 font-display text-lg sm:text-xl font-extrabold text-white leading-tight truncate">
                                {featuredTeam.team_name}
                              </h3>
                              {!highestBidder && (
                                <p className="text-[11px] text-sky-300/75 mt-0.5">
                                  Selected — awaiting opening bid
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Compact Purse & Squad Metrics */}
                          <div className="mt-4 grid grid-cols-3 gap-2">
                            <div className="ipl-detail-tile rounded-xl px-2.5 py-2">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                                Purse Left
                              </div>
                              <div className="font-display text-xs xl:text-sm 2xl:text-base font-extrabold text-white mt-0.5 tabular-nums whitespace-nowrap">
                                {formatCurrency(featuredTeam.remaining_purse, sym)}
                              </div>
                            </div>
                            <div className="ipl-detail-tile rounded-xl px-2.5 py-2">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                                Max Bid
                              </div>
                              <div className="font-display text-xs xl:text-sm 2xl:text-base font-extrabold text-cyan-300 mt-0.5 tabular-nums whitespace-nowrap">
                                {formatCurrency(featuredTeam.max_bid_allowed, sym)}
                              </div>
                            </div>
                            <div className="ipl-detail-tile rounded-xl px-2.5 py-2">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                                Players Left
                              </div>
                              <div className="font-display text-xs xl:text-sm 2xl:text-base font-extrabold text-white mt-0.5 tabular-nums whitespace-nowrap">
                                {Math.max(0, featuredTeam.squad_size - featuredTeam.players_purchased)}
                                <span className="text-[10px] xl:text-[11px] font-medium text-sky-300/70 ml-1">
                                  ({featuredTeam.players_purchased}/{featuredTeam.squad_size})
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Purse Remaining Progress Bar */}
                          <div className="mt-3">
                            <div className="flex items-center justify-between text-[11px] text-sky-200/70 mb-1">
                              <span>Remaining Budget</span>
                              <span className="font-semibold text-sky-200">{featuredPursePct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-blue-950 overflow-hidden border border-sky-400/15">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-cyan-300 transition-all duration-300"
                                style={{ width: `${featuredPursePct}%` }}
                              />
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="py-6 text-center rounded-xl border border-dashed border-sky-400/25 bg-blue-950/35 px-4">
                          <Gavel className="w-7 h-7 text-sky-400/70 mx-auto mb-2" />
                          <div className="text-sm font-semibold text-sky-100">
                            Waiting for Opening Bid
                          </div>
                          <div className="text-xs text-sky-300/70 mt-1">
                            Bidding opens at {formatCurrency(currentPlayer.base_price, sym)}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Recent Bids Mini Ticker (Real Bids Only) */}
                    {current_player_bids && current_player_bids.length > 0 && (
                      <div className="pt-2.5 border-t border-sky-400/15">
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-sky-300/70 mb-1.5">
                          Recent Bid Activity
                        </div>
                        <div className="space-y-1">
                          {current_player_bids.slice(0, 2).map((b) => (
                            <div
                              key={b.id}
                              className="flex items-center justify-between text-xs px-2.5 py-1 rounded-lg bg-blue-950/55 border border-sky-400/10"
                            >
                              <span className="font-semibold text-sky-100 truncate pr-2">
                                {b.team_name}
                              </span>
                              <span className="font-display font-bold text-cyan-300 shrink-0">
                                {formatCurrency(b.amount, sym)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* --------------------------------------------------------- */}
                {/* CENTER COLUMN — HERO PLAYER PRESENTATION (FOCAL POINT)    */}
                {/* --------------------------------------------------------- */}
                <section className="lg:col-span-4 order-1 lg:order-2 ipl-hero-frame rounded-2xl p-4 sm:p-5 xl:p-6 flex flex-col items-center justify-between relative overflow-hidden">
                  {/* Subtle Stadium Spotlight Aura Behind Portrait */}
                  <div className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-blue-500/20 blur-3xl" />

                  {/* Top Badges Row */}
                  <div className="relative z-10 w-full flex items-center justify-between gap-2">
                    <span className="px-3 py-1 rounded-full bg-blue-950/85 border border-cyan-400/40 text-cyan-200 font-mono text-xs font-bold tracking-wider">
                      {currentPlayer.player_code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {currentPlayer.category_name && (
                        <span className="px-2.5 py-1 rounded-full bg-blue-600/25 border border-sky-400/35 text-sky-100 text-[11px] font-bold uppercase tracking-wider">
                          {currentPlayer.category_name}
                        </span>
                      )}
                      {currentPlayer.is_overseas && (
                        <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-300/45 text-amber-200 text-[11px] font-bold uppercase tracking-wider">
                          Overseas
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Hero Player Portrait (Largest Focal Element with Subtle Left-Right Animated Border) */}
                  <div className="relative z-10 my-3 flex flex-col items-center justify-center flex-1 w-full">
                    <div className="ipl-portrait-animated-frame">
                      <div
                        className={`w-52 sm:w-60 lg:w-[248px] xl:w-[285px] aspect-[3/4] ${
                          showOperatorControls ? "max-h-[38vh] xl:max-h-[42vh]" : "max-h-[46vh] xl:max-h-[50vh]"
                        } rounded-[0.95rem] overflow-hidden bg-gradient-to-b from-[#10295a] via-[#0a1b3d] to-[#050e24] ipl-portrait-ring relative`}
                      >
                        <SafeImage
                          src={playerPhoto}
                          alt={currentPlayer.full_name}
                          className="w-full h-full object-cover object-top"
                          fallback={
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#13326b] to-[#071530] text-sky-200">
                              <span className="font-display text-6xl xl:text-7xl font-extrabold tracking-tight text-white/90">
                                {currentPlayer.full_name
                                  .split(" ")
                                  .map((n) => n[0])
                                  .slice(0, 2)
                                  .join("")}
                              </span>
                              <span className="mt-2 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300/80">
                                {currentPlayer.role_display}
                              </span>
                            </div>
                          }
                        />
                        {/* Subtle bottom vignette inside portrait frame */}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#050d20]/70 to-transparent" />
                      </div>
                    </div>
                  </div>

                  {/* Hero Nameplate */}
                  <div className="relative z-10 w-full text-center pt-1">
                    <h2 className="font-display text-2xl sm:text-3xl xl:text-[2.15rem] font-extrabold uppercase tracking-tight text-white leading-tight drop-shadow-[0_2px_14px_rgba(2,6,23,0.85)]">
                      {currentPlayer.full_name}
                    </h2>
                    <div className="mt-2 inline-flex items-center gap-2 px-4 py-1 rounded-full bg-gradient-to-r from-blue-600/35 via-sky-500/25 to-blue-600/35 border border-sky-400/45">
                      <span className="text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-cyan-200">
                        {currentPlayer.role_display}
                      </span>
                    </div>
                  </div>
                </section>

                {/* --------------------------------------------------------- */}
                {/* RIGHT COLUMN — PLAYER DETAILS DOSSIER                     */}
                {/* --------------------------------------------------------- */}
                <section className="lg:col-span-4 order-3 ipl-glass-panel rounded-2xl p-4 sm:p-5 xl:p-6 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-3 border-b border-sky-400/20">
                      <div className="min-w-0">
                        <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-300">
                          Player Profile
                        </span>
                        <h3 className="mt-0.5 font-display text-xl sm:text-2xl font-extrabold text-white truncate">
                          {currentPlayer.full_name}
                        </h3>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-blue-950/90 border border-sky-400/30 font-mono text-xs font-bold text-sky-200 shrink-0">
                        {currentPlayer.player_code}
                      </span>
                    </div>

                    {/* Base Price Highlight Banner */}
                    <div className="mt-3.5 rounded-xl bg-gradient-to-r from-blue-900/60 to-blue-950/85 border border-sky-400/30 px-4 py-3 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300/80">
                          Base Price
                        </div>
                        <div className="text-xs text-sky-200/70">Tournament Starting Valuation</div>
                      </div>
                      <div className="font-display text-2xl sm:text-[1.65rem] font-extrabold text-cyan-300 tabular-nums">
                        {formatCurrency(currentPlayer.base_price, sym)}
                      </div>
                    </div>

                    {/* Structured Cricket Details Grid */}
                    <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                      <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                          Serial Number
                        </div>
                        <div className="text-sm font-bold text-white font-mono mt-0.5">
                          {currentPlayer.player_code || "—"}
                        </div>
                      </div>

                      <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                          Playing Role
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5 truncate">
                          {currentPlayer.role_display || "—"}
                        </div>
                      </div>

                      <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                          Batting Hand
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5 truncate">
                          {currentPlayer.batting_style_display || "—"}
                        </div>
                      </div>

                      <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                          Bowling Style
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5 truncate">
                          {currentPlayer.bowling_style_display || "—"}
                        </div>
                      </div>

                      <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                          Age
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5">
                          {currentPlayer.age ? `${currentPlayer.age} yrs` : "—"}
                        </div>
                      </div>

                      <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                          City
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5 truncate">
                          {currentPlayer.city || "—"}
                        </div>
                      </div>

                      <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                          Category
                        </div>
                        <div className="text-sm font-bold text-sky-100 mt-0.5 truncate">
                          {currentPlayer.category_name || "General"}
                        </div>
                      </div>

                      <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300/75">
                          Player Type
                        </div>
                        <div className="text-sm font-bold text-sky-100 mt-0.5">
                          {currentPlayer.is_overseas ? "Overseas" : "Domestic"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Real Career Stats (Shown ONLY if player has recorded DB stats) */}
                  {hasCareerStats ? (
                    <div className="pt-3 border-t border-sky-400/15">
                      <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300/75 mb-2">
                        Recorded Cricket Stats
                      </div>
                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div className="ipl-detail-tile rounded-lg py-2 px-1">
                          <div className="text-[10px] text-sky-300/70">Mat</div>
                          <div className="font-display text-sm font-bold text-white">
                            {currentPlayer.matches}
                          </div>
                        </div>
                        <div className="ipl-detail-tile rounded-lg py-2 px-1">
                          <div className="text-[10px] text-sky-300/70">Runs</div>
                          <div className="font-display text-sm font-bold text-white">
                            {currentPlayer.runs}
                          </div>
                        </div>
                        <div className="ipl-detail-tile rounded-lg py-2 px-1">
                          <div className="text-[10px] text-sky-300/70">Wkts</div>
                          <div className="font-display text-sm font-bold text-white">
                            {currentPlayer.wickets}
                          </div>
                        </div>
                        <div className="ipl-detail-tile rounded-lg py-2 px-1">
                          <div className="text-[10px] text-sky-300/70">SR</div>
                          <div className="font-display text-sm font-bold text-cyan-300">
                            {currentPlayer.strike_rate > 0 ? currentPlayer.strike_rate : "—"}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2.5 border-t border-sky-400/15 flex items-center justify-between text-xs text-sky-200/70">
                      <span>Auction Pool Position</span>
                      <strong className="text-white font-semibold">
                        Player #{counts.current_player_index || "—"} of {counts.total_players}
                      </strong>
                    </div>
                  )}
                </section>
              </motion.div>
            ) : showSoldOverlay ? (
              /* =========================================================== */
              /* DRAMATIC IPL SOLD BROADCAST CARD                            */
              /* =========================================================== */
              <motion.div
                key="sold-card"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="w-full max-w-4xl mx-auto ipl-hero-frame rounded-3xl p-8 sm:p-10 text-center border-2 border-cyan-400/60"
              >
                <span className="inline-flex items-center gap-2 px-6 py-1.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-display text-sm font-extrabold uppercase tracking-[0.25em] shadow-[0_0_24px_rgba(34,211,238,0.4)]">
                  <CheckCircle2 className="w-4 h-4" /> SOLD
                </span>

                <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-8 sm:gap-12">
                  <div className="flex flex-col items-center">
                    <div className="ipl-portrait-animated-frame">
                      <div className="w-40 aspect-[3/4] rounded-[0.95rem] overflow-hidden bg-blue-950 ipl-portrait-ring">
                        <SafeImage
                          src={resolveMediaUrl(session.last_action_payload?.player?.photo)}
                          alt={session.last_action_payload?.player?.full_name || "Player"}
                          className="w-full h-full object-cover object-top"
                          fallback={
                            <div className="w-full h-full flex items-center justify-center font-display text-5xl font-extrabold text-white">
                              {session.last_action_payload?.player?.full_name?.[0]}
                            </div>
                          }
                        />
                      </div>
                    </div>
                    <h2 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold uppercase text-white">
                      {session.last_action_payload?.player?.full_name}
                    </h2>
                    <p className="text-sm text-sky-200/80 mt-0.5">
                      {session.last_action_payload?.player?.player_code} •{" "}
                      {session.last_action_payload?.player?.role_display}
                    </p>
                  </div>

                  <div className="text-center sm:text-left">
                    <div className="text-xs font-bold uppercase tracking-[0.22em] text-cyan-300">
                      Winning Bid
                    </div>
                    <div className="font-display text-5xl sm:text-6xl font-extrabold text-white mt-1 tabular-nums drop-shadow-[0_0_28px_rgba(56,189,248,0.4)]">
                      {formatCurrency(session.last_action_payload?.final_price, sym)}
                    </div>

                    <div className="mt-5 inline-flex items-center gap-3.5 px-5 py-3 rounded-2xl bg-blue-950/85 border border-cyan-400/45 shadow-lg">
                      <div className="w-12 h-12 rounded-xl bg-blue-900/80 border border-sky-400/40 p-1 overflow-hidden flex items-center justify-center shrink-0">
                        <SafeImage
                          src={resolveMediaUrl(session.last_action_payload?.team?.logo)}
                          alt={session.last_action_payload?.team?.short_name || "Team"}
                          className="w-full h-full object-cover rounded-lg"
                          fallback={
                            <span className="font-display font-extrabold text-cyan-200">
                              {session.last_action_payload?.team?.short_name}
                            </span>
                          }
                        />
                      </div>
                      <div className="text-left">
                        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-300/80">
                          Purchased By
                        </div>
                        <div className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight">
                          {session.last_action_payload?.team?.name ||
                            session.last_action_payload?.team?.short_name}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : showUnsoldOverlay ? (
              /* =========================================================== */
              /* UNSOLD BROADCAST CARD                                       */
              /* =========================================================== */
              <motion.div
                key="unsold-card"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="w-full max-w-2xl mx-auto ipl-glass-panel rounded-3xl p-8 sm:p-10 text-center border-rose-400/40"
              >
                <span className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-rose-600/90 text-white font-display text-sm font-extrabold uppercase tracking-[0.22em]">
                  <XCircle className="w-4 h-4" /> UNSOLD
                </span>
                <h2 className="mt-5 font-display text-3xl sm:text-4xl font-extrabold uppercase text-white">
                  {session.last_action_payload?.player?.full_name}
                </h2>
                <p className="mt-2 text-base text-sky-200/80">
                  {session.last_action_payload?.player?.player_code} •{" "}
                  {session.last_action_payload?.player?.role_display} • Base Price{" "}
                  <strong className="text-white">
                    {formatCurrency(session.last_action_payload?.player?.base_price, sym)}
                  </strong>
                </p>
                <p className="mt-3 text-sm text-sky-300/70">
                  Moved to the unsold pool for re-auction if enabled.
                </p>
              </motion.div>
            ) : (
              /* =========================================================== */
              /* STANDBY / COMPLETED BROADCAST CARD                          */
              /* =========================================================== */
              <motion.div
                key="standby-card"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="w-full max-w-3xl mx-auto ipl-hero-frame rounded-3xl p-8 sm:p-12 text-center"
              >
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-blue-600/40 to-blue-950 border border-cyan-400/45 flex items-center justify-center mx-auto mb-5 shadow-[0_0_32px_rgba(37,99,235,0.4)] overflow-hidden">
                  <SafeImage
                    src={tournamentLogo}
                    alt={tournament.name}
                    className="w-full h-full object-cover"
                    fallback={<Trophy className="w-10 h-10 text-cyan-300" />}
                  />
                </div>
                <div className="text-xs font-bold uppercase tracking-[0.28em] text-cyan-300">
                  {tournament.season} • Live Player Auction
                </div>
                <h2 className="mt-2 font-display text-3xl sm:text-5xl font-extrabold uppercase tracking-tight bg-gradient-to-r from-white via-sky-100 to-cyan-200 bg-clip-text text-transparent">
                  {tournament.name}
                </h2>
                <p className="mt-3 text-base text-sky-200/80 max-w-xl mx-auto">
                  {session.status === "COMPLETED"
                    ? "The auction has concluded. Thank you to all franchises, players, and viewers!"
                    : "Standby — waiting for the auctioneer to bring the next player onto the podium."}
                </p>

                <div className="mt-7 grid grid-cols-3 gap-3 max-w-md mx-auto">
                  <div className="ipl-detail-tile rounded-xl py-3 px-2">
                    <div className="text-[11px] uppercase tracking-wider text-sky-300/75">Teams</div>
                    <div className="font-display text-2xl font-extrabold text-white">
                      {teams.length}
                    </div>
                  </div>
                  <div className="ipl-detail-tile rounded-xl py-3 px-2">
                    <div className="text-[11px] uppercase tracking-wider text-sky-300/75">Sold</div>
                    <div className="font-display text-2xl font-extrabold text-cyan-300">
                      {counts.sold_count}
                    </div>
                  </div>
                  <div className="ipl-detail-tile rounded-xl py-3 px-2">
                    <div className="text-[11px] uppercase tracking-wider text-sky-300/75">
                      Remaining
                    </div>
                    <div className="font-display text-2xl font-extrabold text-white">
                      {counts.remaining_count}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* ===================================================================== */}
      {/* INTEGRATED OPERATOR CONTROL BAR (Authorized Operators ONLY)           */}
      {/* ===================================================================== */}
      {showOperatorControls && (
        <section className="relative z-20 bg-[#071530]/92 backdrop-blur-md border-t border-sky-400/25 px-4 sm:px-6 xl:px-8 py-2 shrink-0">
          <div className="w-full max-w-[1680px] mx-auto flex flex-col gap-2">
            {/* Row 1: Team Selection + Keyboard Quick-Type Pill + Bid Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0b1f47]/80 border border-sky-400/20 rounded-xl px-3 py-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      teams.length > 0 &&
                      setSelectedTeamIndex((prev) => (prev - 1 + teams.length) % teams.length)
                    }
                    className="p-1.5 rounded-lg border border-sky-400/25 bg-blue-950/80 hover:bg-blue-900 text-sky-100 transition"
                    title="Previous Team (Left Arrow)"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      teams.length > 0 &&
                      setSelectedTeamIndex((prev) => (prev + 1) % teams.length)
                    }
                    className="p-1.5 rounded-lg border border-sky-400/25 bg-blue-950/80 hover:bg-blue-900 text-sky-100 transition"
                    title="Next Team (Right Arrow)"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {selectedTeam ? (
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-md bg-blue-600 text-white font-display font-extrabold tracking-wide">
                      {selectedTeam.short_name}
                    </span>
                    <span className="text-sky-200/80">
                      Purse:{" "}
                      <strong className="text-white">
                        {formatCurrency(selectedTeam.remaining_purse, sym)}
                      </strong>
                    </span>
                    <span className="hidden sm:inline text-sky-500/40">|</span>
                    <span className="hidden sm:inline text-sky-200/80">
                      Max Bid:{" "}
                      <strong className="text-cyan-300">
                        {formatCurrency(selectedTeam.max_bid_allowed, sym)}
                      </strong>
                    </span>
                    <span className="hidden md:inline text-sky-500/40">|</span>
                    <span className="hidden md:inline text-sky-200/80">
                      Squad:{" "}
                      <strong className="text-white">
                        {selectedTeam.players_purchased}/{selectedTeam.squad_size}
                      </strong>
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-sky-300/75">No approved teams</span>
                )}

                {teamSearchBuffer && (
                  <span className="px-2.5 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/50 text-xs font-bold text-cyan-200 inline-flex items-center gap-1.5">
                    Typing: <span className="font-mono uppercase">{teamSearchBuffer}</span>
                    {teamSearchMatchedName ? ` → ${teamSearchMatchedName}` : " (no match)"}
                  </span>
                )}
              </div>

              {/* Bid Step Buttons + Exact Input + Bid Button */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-lg border border-sky-400/30 overflow-hidden bg-blue-950/85">
                  <button
                    type="button"
                    disabled={
                      busy ||
                      !highestBidder ||
                      (currentPlayer ? session.current_bid <= currentPlayer.base_price : true)
                    }
                    onClick={handleBidDownAction}
                    title={`Decrease Bid by ${formatCurrency(tournamentIncrement, sym)} (Down Arrow)`}
                    className="px-2.5 py-1.5 hover:bg-blue-900 text-sky-100 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-35 transition"
                  >
                    <Minus className="w-3.5 h-3.5" /> {formatCurrency(tournamentIncrement, sym)}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !currentPlayer}
                    onClick={handleBidUpAction}
                    title={`Increase Bid by ${formatCurrency(tournamentIncrement, sym)} (Up Arrow)`}
                    className="px-2.5 py-1.5 hover:bg-blue-800/80 border-l border-sky-400/30 text-cyan-200 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-35 transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> {formatCurrency(tournamentIncrement, sym)}
                  </button>
                </div>

                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={exactBidInput}
                  onChange={(e) => setExactBidInput(e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="Exact ₹..."
                  className="w-24 px-2.5 py-1.5 rounded-lg bg-[#050d20] border border-sky-400/30 text-xs text-white placeholder:text-sky-300/50 focus:outline-none focus:border-cyan-400"
                />

                <button
                  type="button"
                  disabled={!selectedTeamCanBid}
                  onClick={handlePlaceBidForSelected}
                  title={
                    selectedTeam && !selectedTeamCanBid
                      ? highestBidder?.team_id === selectedTeam.team_id
                        ? "Already the leading team — press Up Arrow to raise bid"
                        : `Exceeds max bid (${formatCurrency(selectedTeam.max_bid_allowed, sym)})`
                      : "Place bid for selected team"
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-400 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-sm transition"
                >
                  <Gavel className="w-3.5 h-3.5" />
                  Bid {formatCurrency(targetBidAmount, sym)}
                  {selectedTeam ? ` (${selectedTeam.short_name})` : ""}
                </button>
              </div>
            </div>

            {/* Row 2: Main Auction Workflow Actions + Compact Keyboard Guide */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {!isLive && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction("start", {}, "Auction started!")}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-40 transition"
                  >
                    <Play className="w-3.5 h-3.5" /> Start Auction
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction("next-player", {}, "Next player loaded")}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 border border-sky-400/35 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition"
                >
                  <SkipForward className="w-3.5 h-3.5" /> Next Player
                </button>

                <div className="hidden xl:inline-flex items-center gap-2 ml-1 px-3 py-1 rounded-lg bg-[#050e24]/85 border border-sky-400/20 text-[11px] font-medium text-sky-200/85">
                  <Keyboard className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-sky-400/30 font-mono text-[10px] text-white">
                      ←
                    </kbd>
                    <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-sky-400/30 font-mono text-[10px] text-white ml-0.5">
                      →
                    </kbd>{" "}
                    Team
                  </span>
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-sky-400/30 font-mono text-[10px] text-white">
                      CSK
                    </kbd>{" "}
                    Type Code
                  </span>
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-sky-400/30 font-mono text-[10px] text-white">
                      ↑
                    </kbd>{" "}
                    +{formatCurrency(tournamentIncrement, sym)}
                  </span>
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-sky-400/30 font-mono text-[10px] text-white">
                      ↓
                    </kbd>{" "}
                    -{formatCurrency(tournamentIncrement, sym)}
                  </span>
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-blue-950 border border-sky-400/30 font-mono text-[10px] text-white">
                      Enter
                    </kbd>{" "}
                    Bid / Sold
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy || !currentPlayer || !highestBidder}
                  onClick={openConfirmSold}
                  className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 disabled:opacity-35 shadow-sm transition"
                >
                  <CheckCircle2 className="w-4 h-4" /> SOLD
                </button>

                <button
                  type="button"
                  disabled={busy || !currentPlayer}
                  onClick={() => {
                    if (!currentPlayer) return;
                    setConfirmState({
                      open: true,
                      title: "Mark Player UNSOLD",
                      message: `Mark ${currentPlayer.full_name} as UNSOLD?`,
                      confirmLabel: "Mark Unsold",
                      variant: "danger",
                      action: async () => {
                        setConfirmState(null);
                        await runAction("unsold", {}, `${currentPlayer.full_name} marked UNSOLD`);
                      },
                    });
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-35 transition"
                >
                  <XCircle className="w-4 h-4" /> Unsold
                </button>

                <button
                  type="button"
                  disabled={busy || !currentPlayer}
                  onClick={() => runAction("skip", {}, "Player skipped")}
                  className="px-2.5 py-1.5 rounded-lg border border-sky-400/25 bg-blue-950/80 hover:bg-blue-900 text-sky-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1 disabled:opacity-35 transition"
                >
                  <FastForward className="w-3.5 h-3.5" /> Skip
                </button>

                <button
                  type="button"
                  disabled={busy || counts.unsold_count === 0}
                  onClick={() =>
                    setConfirmState({
                      open: true,
                      title: "Re-Auction Unsold Players",
                      message: `Move all ${counts.unsold_count} unsold player(s) back to the queue for Round ${
                        session.current_round + 1
                      }?`,
                      confirmLabel: "Re-Auction All",
                      variant: "primary",
                      action: async () => {
                        setConfirmState(null);
                        await runAction("reauction", {}, "Unsold players restored to queue");
                      },
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-sky-400/25 bg-blue-950/80 hover:bg-blue-900 text-sky-100 text-xs sm:text-sm font-medium inline-flex items-center gap-1 disabled:opacity-35 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Re-Auction ({counts.unsold_count})
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    setConfirmState({
                      open: true,
                      title: "Undo Last Action",
                      message:
                        "Undo the last bid or reverse the most recent SOLD/UNSOLD transaction?",
                      confirmLabel: "Undo",
                      variant: "danger",
                      action: async () => {
                        setConfirmState(null);
                        await runAction("undo", {}, "Last action undone");
                      },
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-35 transition"
                >
                  <Undo2 className="w-3.5 h-3.5" /> Undo
                </button>

                <button
                  type="button"
                  disabled={busy || session.status === "COMPLETED"}
                  onClick={() =>
                    setConfirmState({
                      open: true,
                      title: "End Auction",
                      message: "Finalize and mark this tournament auction as COMPLETED?",
                      confirmLabel: "End Auction",
                      variant: "danger",
                      action: async () => {
                        setConfirmState(null);
                        await runAction("end", {}, "Auction finalized");
                      },
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-35 transition"
                >
                  <Power className="w-3.5 h-3.5" /> End
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* BOTTOM HORIZONTAL TEAM SHORTCUT DOCK + T / P / M QUICK-ACCESS BUTTONS */}
      {/* ===================================================================== */}
      <footer className="relative z-20 ipl-team-dock shrink-0">
        <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-6 xl:px-8 py-2.5 flex items-center gap-3">
          <div className="flex-1 min-w-0 flex items-stretch gap-2.5 overflow-x-auto ipl-scrollbar pb-0.5">
            {teams.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-sky-200/70 py-1.5">
                <Shield className="w-4 h-4 text-sky-400" /> No approved franchises registered yet.
              </div>
            ) : (
              teams.map((t, idx) => {
                const logo = resolveMediaUrl(t.logo);
                const isLeading = highestBidder?.team_id === t.team_id;
                const isSelected = showOperatorControls && selectedTeamIndex === idx;

                return (
                  <button
                    key={t.team_id}
                    ref={(el) => {
                      teamButtonRefs.current[idx] = el;
                    }}
                    type="button"
                    onClick={() => {
                      if (showOperatorControls) setSelectedTeamIndex(idx);
                    }}
                    className={`group flex items-center gap-3 px-3.5 py-2 rounded-xl border shrink-0 min-w-[205px] max-w-[250px] text-left transition-all ${
                      isLeading
                        ? "bg-gradient-to-r from-blue-700/70 to-blue-900/85 border-cyan-400 shadow-[0_0_22px_rgba(34,211,238,0.28)]"
                        : isSelected
                        ? "bg-blue-900/65 border-blue-400 ring-1 ring-blue-400/60 shadow-[0_0_18px_rgba(59,130,246,0.24)]"
                        : "bg-[#091734]/80 border-sky-400/18 hover:border-sky-400/40 hover:bg-[#0e224d]/85"
                    } ${showOperatorControls ? "cursor-pointer" : "cursor-default"}`}
                  >
                    {/* Team Logo Crest */}
                    <div
                      className={`w-10 h-10 rounded-full p-0.5 flex items-center justify-center overflow-hidden shrink-0 border ${
                        isLeading
                          ? "bg-blue-950 border-cyan-300"
                          : isSelected
                          ? "bg-blue-950 border-blue-300"
                          : "bg-[#050e24] border-sky-400/30"
                      }`}
                    >
                      <SafeImage
                        src={logo}
                        alt={t.team_name}
                        className="w-full h-full object-cover rounded-full"
                        fallback={
                          <span className="font-display text-xs font-extrabold text-cyan-200">
                            {t.short_name}
                          </span>
                        }
                      />
                    </div>

                    {/* Team Name, Purse & Player Count */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-display text-sm font-extrabold tracking-wide text-white inline-flex items-center gap-1.5 truncate">
                          {t.short_name}
                          {isLeading && (
                            <span
                              className="w-2 h-2 rounded-full bg-cyan-300 animate-pulse shrink-0"
                              title="Leading Bidder"
                            />
                          )}
                        </span>
                        <span
                          className={`text-[10px] font-bold shrink-0 ${
                            isLeading ? "text-cyan-200" : "text-sky-300/80"
                          }`}
                        >
                          {t.players_purchased}/{t.squad_size}
                        </span>
                      </div>
                      <div className="text-[11px] text-sky-200/75 truncate leading-tight">
                        {t.team_name}
                      </div>
                      <div className="mt-0.5 text-[11px] font-bold text-cyan-300 tabular-nums">
                        {formatCurrency(t.remaining_purse, sym)}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Bottom-Right Quick-Access Floating Shortcut Buttons: T (Teams), P (Players), M (Manage) */}
          <div className="shrink-0 pl-3 border-l border-sky-400/25 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "T" ? null : "T")}
              title="T — Teams & Squads"
              className={`w-11 h-11 rounded-xl font-display font-extrabold text-sm flex flex-col items-center justify-center border transition-all shadow-md ${
                activeDrawer === "T"
                  ? "bg-cyan-400 text-slate-950 border-cyan-200 shadow-[0_0_20px_rgba(34,211,238,0.45)]"
                  : "bg-gradient-to-b from-blue-800/90 to-blue-950/95 hover:from-blue-700 hover:to-blue-900 text-cyan-200 border-sky-400/40"
              }`}
            >
              <span className="leading-none">T</span>
              <span className="text-[8px] font-semibold uppercase tracking-wider opacity-85 mt-0.5">
                Teams
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "P" ? null : "P")}
              title="P — Complete Players List"
              className={`w-11 h-11 rounded-xl font-display font-extrabold text-sm flex flex-col items-center justify-center border transition-all shadow-md ${
                activeDrawer === "P"
                  ? "bg-cyan-400 text-slate-950 border-cyan-200 shadow-[0_0_20px_rgba(34,211,238,0.45)]"
                  : "bg-gradient-to-b from-blue-800/90 to-blue-950/95 hover:from-blue-700 hover:to-blue-900 text-cyan-200 border-sky-400/40"
              }`}
            >
              <span className="leading-none">P</span>
              <span className="text-[8px] font-semibold uppercase tracking-wider opacity-85 mt-0.5">
                Players
              </span>
            </button>

            {isAuthorizedOperator && !forcedPublic && (
              <button
                type="button"
                onClick={() => setActiveDrawer(activeDrawer === "M" ? null : "M")}
                title="M — Auction Management Controls"
                className={`w-11 h-11 rounded-xl font-display font-extrabold text-sm flex flex-col items-center justify-center border transition-all shadow-md ${
                  activeDrawer === "M"
                    ? "bg-amber-400 text-slate-950 border-amber-200 shadow-[0_0_20px_rgba(251,191,36,0.45)]"
                    : "bg-gradient-to-b from-blue-600/90 to-blue-900/95 hover:from-blue-500 hover:to-blue-800 text-white border-cyan-400/50"
                }`}
              >
                <span className="leading-none">M</span>
                <span className="text-[8px] font-semibold uppercase tracking-wider opacity-90 mt-0.5">
                  Manage
                </span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* ===================================================================== */}
      {/* T (TEAMS), P (PLAYERS), AND M (MANAGE) INTERACTIVE DRAWERS            */}
      {/* ===================================================================== */}
      <AuctionQuickDrawers
        activeDrawer={activeDrawer}
        onClose={() => setActiveDrawer(null)}
        onOpenDrawer={(d) => setActiveDrawer(d)}
        state={state}
        players={players}
        isAuthorizedOperator={isAuthorizedOperator && !forcedPublic}
        selectedTeamIndex={selectedTeamIndex}
        onSelectTeamIndex={setSelectedTeamIndex}
        tournamentIncrement={tournamentIncrement}
        exactBidInput={exactBidInput}
        onExactBidChange={setExactBidInput}
        targetBidAmount={targetBidAmount}
        selectedTeamCanBid={selectedTeamCanBid}
        busy={busy}
        onRunAction={runAction}
        onBidUp={handleBidUpAction}
        onBidDown={handleBidDownAction}
        onPlaceBid={handlePlaceBidForSelected}
        onRequestConfirmSold={openConfirmSold}
        onRequestConfirmUnsold={() => {
          if (!currentPlayer) return;
          setConfirmState({
            open: true,
            title: "Mark Player UNSOLD",
            message: `Mark ${currentPlayer.full_name} as UNSOLD?`,
            confirmLabel: "Mark Unsold",
            variant: "danger",
            action: async () => {
              setConfirmState(null);
              await runAction("unsold", {}, `${currentPlayer.full_name} marked UNSOLD`);
            },
          });
        }}
        onRequestConfirmReauction={() =>
          setConfirmState({
            open: true,
            title: "Re-Auction Unsold Players",
            message: `Move all ${counts.unsold_count} unsold player(s) back to the queue for Round ${
              session.current_round + 1
            }?`,
            confirmLabel: "Re-Auction All",
            variant: "primary",
            action: async () => {
              setConfirmState(null);
              await runAction("reauction", {}, "Unsold players restored to queue");
            },
          })
        }
        onRequestConfirmUndo={() =>
          setConfirmState({
            open: true,
            title: "Undo Last Action",
            message: "Undo the last bid or reverse the most recent SOLD/UNSOLD transaction?",
            confirmLabel: "Undo",
            variant: "danger",
            action: async () => {
              setConfirmState(null);
              await runAction("undo", {}, "Last action undone");
            },
          })
        }
        onRequestConfirmEnd={() =>
          setConfirmState({
            open: true,
            title: "End Auction",
            message: "Finalize and mark this tournament auction as COMPLETED?",
            confirmLabel: "End Auction",
            variant: "danger",
            action: async () => {
              setConfirmState(null);
              await runAction("end", {}, "Auction finalized");
            },
          })
        }
      />

      <ConfirmModal
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ""}
        message={confirmState?.message || ""}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant}
        onConfirm={() => confirmState?.action()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};
