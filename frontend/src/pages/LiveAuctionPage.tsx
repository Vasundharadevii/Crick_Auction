import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Trophy,
  Radio,
  WifiOff,
  Gavel,
  CheckCircle2,
  XCircle,
  Maximize2,
  Minimize2,
  Copy,
  Check,
  AlertCircle,
  ArrowLeft,
  Clock,
  Shield,
  Volume2,
  VolumeX,
  Sparkles,
} from "lucide-react";
import stadiumBg from "../assets/stadium-arena-bg.jpg";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { useAuctionSocket } from "../hooks/useAuctionSocket";
import { Player } from "../types";
import { ConfirmModal } from "../components/ConfirmModal";
import { AuctionQuickDrawers, QuickDrawerType } from "../components/auction/AuctionQuickDrawers";
import { playSoldSound, playUnsoldSound, unlockAuctionAudio } from "../utils/auctionSound";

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

const TIER_LABEL: Record<string, { text: string; cls: string }> = {
  STAR: { text: "STAR PLAYER", cls: "bg-amber-400/20 text-amber-200 border-amber-400/60" },
  GOLD: { text: "GOLD PLAYER", cls: "bg-yellow-500/20 text-yellow-200 border-yellow-400/50" },
  SILVER: { text: "SILVER PLAYER", cls: "bg-blue-400/20 text-blue-100 border-blue-300/45" },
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

  const canOperate = isAuthorizedOperator && !forcedPublic;

  const [selectedTeamIndex, setSelectedTeamIndex] = useState<number>(0);
  const [exactBidInput, setExactBidInput] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<QuickDrawerType>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Audio control (respects browser autoplay rules; off until enabled by user interaction)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const lastPlayedEventRef = useRef<string>("");

  // Live broadcast clock / timer readout
  const [clockText, setClockText] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
  );

  // Keyboard team short-name quick search state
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
    const id = window.setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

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

  // Play short broadcast sound ONCE when a new SOLD or UNSOLD result arrives and sound is ON
  useEffect(() => {
    const actionType = state?.session.last_action_type;
    const stamp = state?.session.last_action_payload?.timestamp || state?.session.updated_at || "";
    if (!actionType || !stamp) return;
    const eventKey = `${actionType}:${stamp}`;
    if (lastPlayedEventRef.current === "") {
      // Seed initial state without firing sound unexpectedly on page load
      lastPlayedEventRef.current = eventKey;
      return;
    }
    if (lastPlayedEventRef.current === eventKey) return;
    lastPlayedEventRef.current = eventKey;

    if (!soundEnabled) return;
    if (actionType === "SOLD") {
      playSoldSound();
    } else if (actionType === "UNSOLD") {
      playUnsoldSound();
    }
  }, [state?.session.last_action_type, state?.session.last_action_payload?.timestamp, state?.session.updated_at, soundEnabled]);

  const toggleSound = () => {
    if (!soundEnabled) {
      unlockAuctionAudio();
      setSoundEnabled(true);
      showToast("ok", "Auction sound effects enabled");
    } else {
      setSoundEnabled(false);
    }
  };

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
    toastTimerRef.current = window.setTimeout(() => setNotice(null), 3400);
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
      variant: "primary",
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

  const handleBidUpAction = useCallback(() => {
    if (!canOperate || busyRef.current || !session) return;
    if (!currentPlayer) {
      showToast("err", "No player on stage. Open M (Manage) or press Enter for Next Player.");
      return;
    }

    if (!highestBidder || session.current_bid <= 0) {
      if (!selectedTeam) {
        showToast("err", "Select a team first using Left/Right arrows or short name.");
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
      `Bid raised to ${formatCurrency(session.current_bid + tournamentIncrement, sym)}`
    );
  }, [
    canOperate,
    session,
    currentPlayer,
    highestBidder,
    selectedTeam,
    tournamentIncrement,
    sym,
    runAction,
    showToast,
  ]);

  const handleBidDownAction = useCallback(() => {
    if (!canOperate || busyRef.current || !session) return;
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
      `Bid lowered by ${formatCurrency(tournamentIncrement, sym)}`
    );
  }, [canOperate, session, currentPlayer, highestBidder, tournamentIncrement, sym, runAction, showToast]);

  // Full Organizer Keyboard Controller
  useEffect(() => {
    if (!canOperate) return;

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
          if (isLive) runAction("next-player", {}, "Next player loaded");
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
    canOperate,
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
        className="min-h-screen ipl-arena-root relative flex flex-col items-center justify-center p-6 text-white"
        style={{ backgroundImage: `url(${stadiumBg})` }}
      >
        <div className="absolute inset-0 ipl-arena-overlay" />
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-12 h-12 rounded-full border-4 border-blue-300/30 border-t-amber-400 animate-spin" />
          <p className="mt-4 font-display text-lg font-semibold text-white">
            Connecting to Live Auction Stadium...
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
          <p className="mt-2 text-sm text-blue-100/80">{error || "Tournament not found."}</p>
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

  const { tournament, counts } = state;
  const tournamentLogo = resolveMediaUrl(tournament.logo);
  const playerPhoto = resolveMediaUrl(currentPlayer?.photo);

  const showSoldOverlay = session.last_action_type === "SOLD" && !currentPlayer;
  const showUnsoldOverlay = session.last_action_type === "UNSOLD" && !currentPlayer;

  const featuredTeam = highestBidder || (canOperate ? selectedTeam : null);
  const featuredPursePct = featuredTeam
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round((featuredTeam.remaining_purse / Math.max(1, featuredTeam.total_purse)) * 100)
        )
      )
    : 0;

  const tierInfo =
    TIER_LABEL[(currentPlayer?.category_tier || "SILVER").toUpperCase()] || TIER_LABEL.SILVER;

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
      {/* Balanced Light Stadium Overlay — Stadium Architecture & Floodlights Clearly Visible */}
      <div className="pointer-events-none fixed inset-0 ipl-arena-overlay" />

      {/* ===================================================================== */}
      {/* REFINED BORDERLESS FLOATING HEADER (Blends Naturally Into Stadium)    */}
      {/* ===================================================================== */}
      <header className="relative z-20 ipl-header-clean shrink-0">
        <div className="w-full max-w-[1680px] mx-auto px-5 sm:px-8 xl:px-10 pt-3.5 pb-2 flex items-center justify-between gap-4">
          {/* Left: Tournament Crest & Elegant Heading */}
          <div className="flex items-center gap-3.5 min-w-0">
            {canOperate && (
              <Link
                to={`/dashboard/tournaments/${tournament.id}`}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white backdrop-blur-md transition shrink-0"
                title="Back to Tournament Management"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
            )}

            <div className="w-11 h-11 rounded-full bg-blue-900/70 border border-amber-400/60 p-0.5 flex items-center justify-center overflow-hidden shrink-0 shadow-lg">
              <SafeImage
                src={tournamentLogo}
                alt={tournament.name}
                className="w-full h-full object-cover rounded-full"
                fallback={<Trophy className="w-5 h-5 text-amber-300" />}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-0.5 w-5 rounded-full bg-amber-400 hidden sm:inline-block" />
                <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300 truncate">
                  {tournament.season}
                  {tournament.venue || tournament.location
                    ? ` • ${tournament.venue || tournament.location}`
                    : ""}
                </span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl xl:text-3xl font-extrabold tracking-tight text-white truncate drop-shadow-[0_2px_10px_rgba(4,12,32,0.85)]">
                {tournament.name}
              </h1>
            </div>
          </div>

          {/* Right: Subtle Live Status, Timer, Sound On/Off, Share & Fullscreen */}
          <div className="flex items-center gap-2.5 shrink-0">
            <span
              title={connected ? "Real-time sync connected" : "Reconnecting..."}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider backdrop-blur-md ${
                isLive
                  ? "bg-blue-600/50 text-white border border-amber-400/50"
                  : "bg-slate-900/55 text-blue-100 border border-white/20"
              }`}
            >
              {connected ? (
                <Radio
                  className={`w-3.5 h-3.5 ${
                    isLive ? "text-amber-300 animate-pulse" : "text-blue-300"
                  }`}
                />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-300" />
              )}
              {isLive ? "LIVE" : session.status.replace("_", " ")}
            </span>

            {/* Timer / Broadcast Clock */}
            <span
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0a1c42]/65 border border-white/15 backdrop-blur-md font-mono text-xs font-semibold text-blue-100"
              title="Live Auction Timer / Clock"
            >
              <Clock className="w-3.5 h-3.5 text-amber-300" />
              {session.timer_running && session.timer_seconds_remaining > 0
                ? `${session.timer_seconds_remaining}s`
                : clockText}
            </span>

            {/* Sound On / Off Toggle */}
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? "Mute auction sound effects" : "Enable SOLD/UNSOLD sound effects"}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md transition border ${
                soundEnabled
                  ? "bg-amber-400/20 border-amber-400/55 text-amber-200"
                  : "bg-white/10 border-white/15 text-blue-100 hover:bg-white/20"
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{soundEnabled ? "Sound On" : "Sound Off"}</span>
            </button>

            {canOperate && (
              <button
                type="button"
                onClick={copyPublicDisplayLink}
                title="Copy public viewer link"
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white backdrop-blur-md transition"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-300" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Share
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              title="Toggle fullscreen"
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white backdrop-blur-md transition"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Subtle Floating Toast + Keyboard Quick-Type Pill */}
      <AnimatePresence>
        {(notice || teamSearchBuffer) && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed top-20 right-6 z-50 flex flex-col items-end gap-2"
          >
            {teamSearchBuffer && (
              <div className="px-4 py-2 rounded-full bg-[#102759]/92 border border-amber-400/60 text-xs font-bold text-amber-200 shadow-xl backdrop-blur-md">
                Team Code: <span className="font-mono text-white uppercase">{teamSearchBuffer}</span>
                {teamSearchMatchedName ? ` → ${teamSearchMatchedName}` : " (no match)"}
              </div>
            )}
            {notice && (
              <div
                className={`px-4 py-2.5 rounded-xl shadow-2xl border backdrop-blur-md text-sm font-semibold flex items-center gap-2 ${
                  notice.type === "ok"
                    ? "bg-[#102759]/92 border-blue-300/45 text-white"
                    : "bg-rose-950/92 border-rose-400/55 text-rose-100"
                }`}
              >
                {notice.type === "ok" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
                )}
                {notice.text}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===================================================================== */}
      {/* SPACIOUS, WELL-SEPARATED 3-COLUMN LIVE AUCTION STAGE                  */}
      {/* ===================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center overflow-y-auto lg:overflow-hidden">
        <div className="w-full max-w-[1640px] mx-auto px-5 sm:px-8 xl:px-12 py-4">
          <AnimatePresence mode="wait">
            {currentPlayer ? (
              <motion.div
                key={currentPlayer.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="w-full grid grid-cols-1 lg:grid-cols-[minmax(280px,340px)_1fr_minmax(280px,340px)] gap-7 xl:gap-12 items-center"
              >
                {/* --------------------------------------------------------- */}
                {/* LEFT PANEL — CURRENT BID & BIDDING TEAM                   */}
                {/* --------------------------------------------------------- */}
                <section className="order-2 lg:order-1 ipl-glass-panel rounded-2xl p-5 xl:p-6 space-y-5">
                  {/* Current Bid Highlight */}
                  <div className="ipl-bid-panel rounded-xl p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                        {highestBidder ? "Current Bid" : "Opening Bid"}
                      </span>
                      <span className="text-[11px] font-semibold text-blue-200">
                        +{formatCurrency(tournamentIncrement, sym)}
                      </span>
                    </div>

                    <motion.div
                      key={highestBidder ? session.current_bid : currentPlayer.base_price}
                      initial={{ scale: 1.07 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.22 }}
                      className="mt-2 font-display text-4xl xl:text-[2.75rem] font-extrabold text-white tracking-tight leading-none tabular-nums"
                    >
                      {formatCurrency(
                        highestBidder ? session.current_bid : currentPlayer.base_price,
                        sym
                      )}
                    </motion.div>
                  </div>

                  {/* Bidding / Leading Team Details */}
                  <div className="space-y-4">
                    <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-200/80">
                      {highestBidder ? "Leading Franchise" : "Selected Franchise"}
                    </div>

                    {featuredTeam ? (
                      <>
                        <div className="flex items-center gap-3.5">
                          <div className="w-14 h-14 rounded-full bg-[#0a193a] border-2 border-amber-400/70 p-0.5 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                            <SafeImage
                              src={resolveMediaUrl(featuredTeam.logo)}
                              alt={featuredTeam.short_name}
                              className="w-full h-full object-cover rounded-full"
                              fallback={
                                <span className="font-display text-sm font-extrabold text-amber-300">
                                  {featuredTeam.short_name}
                                </span>
                              }
                            />
                          </div>
                          <div className="min-w-0">
                            <span className="inline-block px-2 py-0.5 rounded bg-blue-600/50 border border-blue-300/35 text-[11px] font-extrabold text-white tracking-wider">
                              {featuredTeam.short_name}
                            </span>
                            <h3 className="mt-1 font-display text-lg font-extrabold text-white leading-tight truncate">
                              {featuredTeam.team_name}
                            </h3>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                              Remaining Purse
                            </div>
                            <div className="font-display text-base font-extrabold text-amber-300 mt-0.5 tabular-nums">
                              {formatCurrency(featuredTeam.remaining_purse, sym)}
                            </div>
                          </div>
                          <div className="ipl-detail-tile rounded-xl px-3 py-2.5">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                              Squad Status
                            </div>
                            <div className="font-display text-base font-extrabold text-white mt-0.5 tabular-nums">
                              {featuredTeam.players_purchased} Bought
                              <span className="block text-[11px] font-medium text-blue-200/80">
                                {Math.max(0, featuredTeam.squad_size - featuredTeam.players_purchased)}{" "}
                                remaining
                              </span>
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-[11px] text-blue-200/80 mb-1">
                            <span>Purse Remaining</span>
                            <span className="font-bold text-white">{featuredPursePct}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-blue-950/90 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-amber-400 transition-all duration-300"
                              style={{ width: `${featuredPursePct}%` }}
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="py-5 px-4 rounded-xl border border-dashed border-blue-300/30 bg-blue-950/35 text-center">
                        <Gavel className="w-6 h-6 text-amber-300 mx-auto mb-1.5" />
                        <p className="text-sm font-semibold text-white">Waiting for Opening Bid</p>
                        <p className="text-xs text-blue-200/75 mt-0.5">
                          Opens at {formatCurrency(currentPlayer.base_price, sym)}
                        </p>
                      </div>
                    )}
                  </div>
                </section>

                {/* --------------------------------------------------------- */}
                {/* CENTER — LARGE RECTANGULAR SHINY GOLD PLAYER SPOTLIGHT    */}
                {/* --------------------------------------------------------- */}
                <section className="order-1 lg:order-2 flex flex-col items-center justify-center relative py-1">
                  {/* Soft Stadium Spotlight Aura behind Rectangular Portrait */}
                  <div className="pointer-events-none absolute w-[360px] h-[440px] xl:w-[430px] xl:h-[510px] rounded-[42px] ipl-spotlight-halo blur-2xl" />

                  {/* Category Pill Floating Tastefully Above Portrait */}
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08, duration: 0.25 }}
                    className="relative z-10 mb-3.5 flex items-center gap-2"
                  >
                    <span
                      className={`px-3.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-[0.16em] border backdrop-blur-md ${tierInfo.cls}`}
                    >
                      {tierInfo.text}
                    </span>
                    {currentPlayer.is_overseas && (
                      <span className="px-3 py-1 rounded-full bg-blue-900/75 border border-blue-300/40 text-blue-100 text-xs font-bold uppercase tracking-wider">
                        Overseas
                      </span>
                    )}
                  </motion.div>

                  {/* Large Rectangular Animated Shiny Metallic Gold Player Photo Frame */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.34, ease: "easeOut" }}
                    className="relative z-10 ipl-gold-rect-frame"
                  >
                    <div className="ipl-gold-rect-inner">
                      <div className="ipl-gold-rect-glint w-[250px] h-[305px] sm:w-[275px] sm:h-[335px] lg:w-[295px] lg:h-[360px] xl:w-[340px] xl:h-[415px] rounded-[15px] overflow-hidden bg-gradient-to-b from-[#17397d] to-[#0a1c44] relative">
                        <SafeImage
                          src={playerPhoto}
                          alt={currentPlayer.full_name}
                          className="w-full h-full object-cover object-top"
                          fallback={
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#1a408c] to-[#0c214d] text-white">
                              <span className="font-display text-6xl xl:text-7xl font-extrabold tracking-tight text-amber-100 drop-shadow-[0_4px_16px_rgba(0,0,0,0.45)]">
                                {currentPlayer.full_name
                                  .split(" ")
                                  .map((n) => n[0])
                                  .slice(0, 2)
                                  .join("")}
                              </span>
                            </div>
                          }
                        />
                        {/* Subtle bottom vignette inside frame for polished broadcast finish */}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#07132c]/60 to-transparent" />
                      </div>
                    </div>
                  </motion.div>

                  {/* Prominent Player Name + Clean Role & Batting Hand Labels */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1, duration: 0.28 }}
                    className="relative z-10 mt-4 text-center px-2"
                  >
                    <h2 className="font-display text-3xl sm:text-4xl xl:text-[2.6rem] font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_3px_18px_rgba(4,12,32,0.92)]">
                      {currentPlayer.full_name}
                    </h2>
                    <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                      <span className="px-4 py-1 rounded-full bg-blue-700/75 border border-blue-300/45 text-xs sm:text-sm font-bold uppercase tracking-wider text-white backdrop-blur-md">
                        {currentPlayer.role_display}
                      </span>
                      <span className="px-3.5 py-1 rounded-full bg-[#0c1e46]/80 border border-amber-400/40 text-xs sm:text-sm font-semibold text-blue-100 backdrop-blur-md">
                        {currentPlayer.batting_style_display}
                      </span>
                    </div>
                  </motion.div>
                </section>

                {/* --------------------------------------------------------- */}
                {/* RIGHT PANEL — STRUCTURED PLAYER DETAILS                   */}
                {/* --------------------------------------------------------- */}
                <section className="order-3 ipl-glass-panel rounded-2xl p-5 xl:p-6 space-y-4">
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-blue-300/20">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
                        Player Details
                      </div>
                      <h3 className="mt-0.5 font-display text-xl font-extrabold text-white truncate">
                        {currentPlayer.full_name}
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-blue-950/85 border border-blue-300/35 font-mono text-xs font-bold text-blue-100 shrink-0">
                      {currentPlayer.player_code}
                    </span>
                  </div>

                  {/* Base Price Highlight */}
                  <div className="rounded-xl bg-blue-900/55 border border-amber-400/35 px-4 py-2.5 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-blue-100">
                      Base Price
                    </span>
                    <span className="font-display text-2xl font-extrabold text-amber-300 tabular-nums">
                      {formatCurrency(currentPlayer.base_price, sym)}
                    </span>
                  </div>

                  {/* Well-Spaced Cricket Profile Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="ipl-detail-tile rounded-xl px-3 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Serial No.
                      </div>
                      <div className="text-sm font-bold text-white font-mono mt-0.5">
                        {currentPlayer.player_code || "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-3 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Category
                      </div>
                      <div className="text-sm font-bold text-amber-300 mt-0.5 truncate">
                        {currentPlayer.category_tier_display || currentPlayer.category_name || "Silver"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-3 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Playing Role
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5 truncate">
                        {currentPlayer.role_display || "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-3 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Batting Hand
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5 truncate">
                        {currentPlayer.batting_style_display || "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-3 py-2 col-span-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Bowling Style
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5 truncate">
                        {currentPlayer.bowling_style_display || "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-3 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Age
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5">
                        {currentPlayer.age ? `${currentPlayer.age} yrs` : "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-3 py-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        City
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5 truncate">
                        {currentPlayer.city || "—"}
                      </div>
                    </div>
                  </div>

                  {hasCareerStats && (
                    <div className="pt-2 border-t border-blue-300/20 grid grid-cols-4 gap-2 text-center">
                      <div className="ipl-detail-tile rounded-lg py-1.5">
                        <div className="text-[10px] text-blue-200/75">Mat</div>
                        <div className="font-display text-sm font-bold text-white">
                          {currentPlayer.matches}
                        </div>
                      </div>
                      <div className="ipl-detail-tile rounded-lg py-1.5">
                        <div className="text-[10px] text-blue-200/75">Runs</div>
                        <div className="font-display text-sm font-bold text-white">
                          {currentPlayer.runs}
                        </div>
                      </div>
                      <div className="ipl-detail-tile rounded-lg py-1.5">
                        <div className="text-[10px] text-blue-200/75">Wkts</div>
                        <div className="font-display text-sm font-bold text-white">
                          {currentPlayer.wickets}
                        </div>
                      </div>
                      <div className="ipl-detail-tile rounded-lg py-1.5">
                        <div className="text-[10px] text-blue-200/75">SR</div>
                        <div className="font-display text-sm font-bold text-amber-300">
                          {currentPlayer.strike_rate > 0 ? currentPlayer.strike_rate : "—"}
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              </motion.div>
            ) : showSoldOverlay ? (
              /* =========================================================== */
              /* CELEBRATORY GREEN SOLD ANIMATION (Blue + Gold + Green)      */
              /* =========================================================== */
              <motion.div
                key="sold-card"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ type: "spring", stiffness: 220, damping: 20 }}
                className="w-full max-w-4xl mx-auto ipl-glass-panel rounded-3xl p-8 sm:p-10 text-center border-2 border-emerald-400/70 relative overflow-hidden"
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.22),transparent_60%)]" />
                <motion.span
                  initial={{ scale: 1.35, rotate: -4 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 260, damping: 16 }}
                  className="relative z-10 inline-flex items-center gap-2 px-7 py-2 rounded-full bg-emerald-500 text-white font-display text-base font-extrabold uppercase tracking-[0.26em] shadow-[0_0_28px_rgba(16,185,129,0.55)]"
                >
                  <CheckCircle2 className="w-5 h-5" /> SOLD <Sparkles className="w-4 h-4 text-amber-200" />
                </motion.span>

                <div className="relative z-10 mt-7 flex flex-col sm:flex-row items-center justify-center gap-8 sm:gap-12">
                  <div className="flex flex-col items-center">
                    <div className="ipl-circle-frame">
                      <div className="w-44 h-44 rounded-full overflow-hidden bg-blue-950 border-2 border-white/25">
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
                    <h2 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold text-white">
                      {session.last_action_payload?.player?.full_name}
                    </h2>
                    <p className="text-sm text-blue-200 mt-0.5">
                      {session.last_action_payload?.player?.player_code} •{" "}
                      {session.last_action_payload?.player?.role_display}
                    </p>
                  </div>

                  <div className="text-center sm:text-left">
                    <div className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">
                      Final Sold Price
                    </div>
                    <div className="font-display text-5xl sm:text-6xl font-extrabold text-white mt-1 tabular-nums">
                      {formatCurrency(session.last_action_payload?.final_price, sym)}
                    </div>

                    <div className="mt-5 inline-flex items-center gap-3.5 px-5 py-3 rounded-2xl bg-[#102759]/90 border border-amber-400/50 shadow-lg">
                      <div className="w-12 h-12 rounded-full bg-[#0a193a] border border-amber-400/60 p-0.5 overflow-hidden flex items-center justify-center shrink-0">
                        <SafeImage
                          src={resolveMediaUrl(session.last_action_payload?.team?.logo)}
                          alt={session.last_action_payload?.team?.short_name || "Team"}
                          className="w-full h-full object-cover rounded-full"
                          fallback={
                            <span className="font-display font-extrabold text-amber-300">
                              {session.last_action_payload?.team?.short_name}
                            </span>
                          }
                        />
                      </div>
                      <div className="text-left">
                        <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">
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
              /* CLEAR RED UNSOLD ANIMATION                                  */
              /* =========================================================== */
              <motion.div
                key="unsold-card"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="w-full max-w-2xl mx-auto ipl-glass-panel rounded-3xl p-8 sm:p-10 text-center border-2 border-rose-500/70 relative overflow-hidden"
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(244,63,94,0.2),transparent_65%)]" />
                <motion.span
                  initial={{ scale: 1.2 }}
                  animate={{ scale: 1 }}
                  className="relative z-10 inline-flex items-center gap-2 px-6 py-2 rounded-full bg-rose-600 text-white font-display text-base font-extrabold uppercase tracking-[0.24em] shadow-[0_0_24px_rgba(225,29,72,0.5)]"
                >
                  <XCircle className="w-5 h-5" /> UNSOLD
                </motion.span>
                <h2 className="relative z-10 mt-5 font-display text-3xl sm:text-4xl font-extrabold text-white">
                  {session.last_action_payload?.player?.full_name}
                </h2>
                <p className="relative z-10 mt-2 text-base text-blue-100">
                  {session.last_action_payload?.player?.player_code} •{" "}
                  {session.last_action_payload?.player?.role_display} • Base{" "}
                  <strong className="text-amber-300">
                    {formatCurrency(session.last_action_payload?.player?.base_price, sym)}
                  </strong>
                </p>
                <p className="relative z-10 mt-3 text-sm text-blue-200/80">
                  Moved to the unsold list for re-auction if enabled.
                </p>
              </motion.div>
            ) : (
              /* =========================================================== */
              /* STANDBY / COMPLETED BROADCAST STAGE                         */
              /* =========================================================== */
              <motion.div
                key="standby-card"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="w-full max-w-3xl mx-auto ipl-glass-panel rounded-3xl p-8 sm:p-12 text-center"
              >
                <div className="w-20 h-20 rounded-full bg-blue-900/75 border-2 border-amber-400/70 flex items-center justify-center mx-auto mb-5 shadow-xl overflow-hidden">
                  <SafeImage
                    src={tournamentLogo}
                    alt={tournament.name}
                    className="w-full h-full object-cover rounded-full"
                    fallback={<Trophy className="w-10 h-10 text-amber-300" />}
                  />
                </div>
                <div className="text-xs font-bold uppercase tracking-[0.26em] text-amber-300">
                  {tournament.season} • Live Cricket Auction
                </div>
                <h2 className="mt-2 font-display text-3xl sm:text-5xl font-extrabold text-white">
                  {tournament.name}
                </h2>
                <p className="mt-3 text-base text-blue-100/85 max-w-xl mx-auto">
                  {session.status === "COMPLETED"
                    ? "The auction has concluded. Thank you to all franchises, players, and viewers!"
                    : "Ready for the next player. Organizers can click M (Manage) or press Enter to bring the next player onto the spotlight."}
                </p>
                <div className="mt-7 grid grid-cols-3 gap-3 max-w-md mx-auto">
                  <div className="ipl-detail-tile rounded-xl py-3 px-2">
                    <div className="text-[11px] uppercase tracking-wider text-blue-200/75">Teams</div>
                    <div className="font-display text-2xl font-extrabold text-white">
                      {teams.length}
                    </div>
                  </div>
                  <div className="ipl-detail-tile rounded-xl py-3 px-2">
                    <div className="text-[11px] uppercase tracking-wider text-blue-200/75">Sold</div>
                    <div className="font-display text-2xl font-extrabold text-emerald-300">
                      {counts.sold_count}
                    </div>
                  </div>
                  <div className="ipl-detail-tile rounded-xl py-3 px-2">
                    <div className="text-[11px] uppercase tracking-wider text-blue-200/75">
                      Remaining
                    </div>
                    <div className="font-display text-2xl font-extrabold text-amber-300">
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
      {/* ONE SINGLE CLEAN PROFESSIONAL FOOTER                                  */}
      {/* Compact Team Logos + Short Abbreviations ONLY + Right-End T / P / M   */}
      {/* ===================================================================== */}
      <footer className="relative z-20 ipl-single-footer shrink-0">
        <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-8 xl:px-10 py-2.5 flex items-center justify-between gap-4">
          {/* Compact Evenly Spaced Team Shortcuts (Logos + Short Abbreviations ONLY) */}
          <div className="flex-1 min-w-0 flex items-center gap-2.5 overflow-x-auto ipl-scrollbar py-0.5">
            {teams.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-blue-200/75 py-1">
                <Shield className="w-4 h-4 text-amber-300" /> No approved teams yet.
              </div>
            ) : (
              teams.map((t, idx) => {
                const logo = resolveMediaUrl(t.logo);
                const isLeading = highestBidder?.team_id === t.team_id;
                const isSelected = canOperate && selectedTeamIndex === idx;

                return (
                  <button
                    key={t.team_id}
                    ref={(el) => {
                      teamButtonRefs.current[idx] = el;
                    }}
                    type="button"
                    onClick={() => {
                      if (canOperate) setSelectedTeamIndex(idx);
                    }}
                    title={`${t.team_name} — Purse: ${formatCurrency(t.remaining_purse, sym)}`}
                    className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border shrink-0 transition-all ${
                      isLeading
                        ? "bg-blue-700/85 border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.32)]"
                        : isSelected
                        ? "bg-blue-600/75 border-blue-200 ring-2 ring-blue-300/45"
                        : "bg-[#102554]/75 border-blue-300/25 hover:border-amber-400/50 hover:bg-[#173370]"
                    } ${canOperate ? "cursor-pointer" : "cursor-default"}`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full p-0.5 flex items-center justify-center overflow-hidden shrink-0 border ${
                        isLeading
                          ? "bg-[#0a193a] border-amber-300"
                          : "bg-[#0a193a] border-blue-300/40"
                      }`}
                    >
                      <SafeImage
                        src={logo}
                        alt={t.short_name}
                        className="w-full h-full object-cover rounded-full"
                        fallback={
                          <span className="font-display text-[11px] font-extrabold text-amber-300">
                            {t.short_name}
                          </span>
                        }
                      />
                    </div>
                    <span className="font-display text-sm font-extrabold tracking-wider text-white">
                      {t.short_name}
                    </span>
                    {isLeading && (
                      <span
                        className="w-2 h-2 rounded-full bg-amber-300 animate-pulse shrink-0"
                        title="Leading Team"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Right End of the SAME Single Footer: T (Teams), P (Players), M (Manage) */}
          <div className="shrink-0 pl-3 border-l border-blue-300/25 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "T" ? null : "T")}
              title="T — Teams & Purchased Squads"
              className={`h-10 px-3.5 rounded-full font-display font-extrabold text-xs tracking-wider inline-flex items-center gap-1.5 border transition-all ${
                activeDrawer === "T"
                  ? "bg-amber-400 text-slate-950 border-amber-200 shadow-md"
                  : "bg-[#132c63] hover:bg-blue-700 text-white border-blue-300/35"
              }`}
            >
              <span className="text-amber-300 font-black">
                {activeDrawer === "T" ? <span className="text-slate-950">T</span> : "T"}
              </span>
              <span className="hidden sm:inline">Teams</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "P" ? null : "P")}
              title="P — Players Pool & Category Filters"
              className={`h-10 px-3.5 rounded-full font-display font-extrabold text-xs tracking-wider inline-flex items-center gap-1.5 border transition-all ${
                activeDrawer === "P"
                  ? "bg-amber-400 text-slate-950 border-amber-200 shadow-md"
                  : "bg-[#132c63] hover:bg-blue-700 text-white border-blue-300/35"
              }`}
            >
              <span className="text-amber-300 font-black">
                {activeDrawer === "P" ? <span className="text-slate-950">P</span> : "P"}
              </span>
              <span className="hidden sm:inline">Players</span>
            </button>

            {canOperate && (
              <button
                type="button"
                onClick={() => setActiveDrawer(activeDrawer === "M" ? null : "M")}
                title="M — Auction Management Controls"
                className={`h-10 px-3.5 rounded-full font-display font-extrabold text-xs tracking-wider inline-flex items-center gap-1.5 border transition-all ${
                  activeDrawer === "M"
                    ? "bg-amber-400 text-slate-950 border-amber-200 shadow-md"
                    : "bg-blue-600 hover:bg-blue-500 text-white border-amber-400/60 shadow-sm"
                }`}
              >
                <span className={activeDrawer === "M" ? "text-slate-950 font-black" : "text-amber-300 font-black"}>
                  M
                </span>
                <span className="hidden sm:inline">Manage</span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* ===================================================================== */}
      {/* T (TEAMS), P (PLAYERS 4-COL GRID), AND M (MANAGE) PANELS              */}
      {/* ===================================================================== */}
      <AuctionQuickDrawers
        activeDrawer={activeDrawer}
        onClose={() => setActiveDrawer(null)}
        onOpenDrawer={(d) => setActiveDrawer(d)}
        state={state}
        players={players}
        isAuthorizedOperator={canOperate}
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
