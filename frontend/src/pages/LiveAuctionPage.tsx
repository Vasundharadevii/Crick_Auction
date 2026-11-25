import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Search,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  Copy,
  Check,
  X,
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Keyboard,
} from "lucide-react";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { useAuctionSocket } from "../hooks/useAuctionSocket";
import { Player } from "../types";
import { ConfirmModal } from "../components/ConfirmModal";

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
  const [queueOpen, setQueueOpen] = useState<boolean>(false);
  const [queueTab, setQueueTab] = useState<"UPCOMING" | "SOLD" | "UNSOLD">("UPCOMING");
  const [queueSearch, setQueueSearch] = useState<string>("");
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
    if (!tournamentId || !isAuthorizedOperator) return;
    try {
      const pRes = await api.get<Player[]>(`/players/?tournament=${tournamentId}`);
      setPlayers(pRes.data);
    } catch {
      // non-fatal
    }
  }, [tournamentId, isAuthorizedOperator]);

  useEffect(() => {
    if (isAuthorizedOperator) {
      fetchRoster();
    }
  }, [isAuthorizedOperator, fetchRoster, state?.session.updated_at]);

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
      showToast("err", `Bid cannot go below base price (${formatCurrency(currentPlayer.base_price, sym)}).`);
      return;
    }
    runAction("adjust-bid", { direction: "DOWN" }, `Bid decreased by ${formatCurrency(tournamentIncrement, sym)}`);
  }, [showOperatorControls, session, currentPlayer, highestBidder, tournamentIncrement, sym, runAction, showToast]);

  // Full Operator Keyboard Controller:
  // ArrowLeft/Right = teams | Type Short Name = search team | ArrowUp/Down = +/- bid increment | Enter = smart confirm | Esc = cancel
  useEffect(() => {
    if (!showOperatorControls) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Allow Escape even when confirm modal or drawer is open
      if (e.key === "Escape") {
        if (confirmState?.open) {
          e.preventDefault();
          setConfirmState(null);
          return;
        }
        if (queueOpen) {
          e.preventDefault();
          setQueueOpen(false);
          return;
        }
        if (teamSearchBuffer) {
          e.preventDefault();
          setTeamSearchBuffer("");
          setTeamSearchMatchedName("");
        }
        return;
      }

      // If Confirm Modal is open, Enter safely confirms it; block all other shortcuts
      if (confirmState?.open) {
        if (e.key === "Enter") {
          e.preventDefault();
          confirmState.action();
        }
        return;
      }

      // Never intercept while typing inside any input, textarea, select, or editable element
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable ||
        queueOpen
      ) {
        return;
      }

      // Ignore browser/OS shortcuts with Ctrl/Alt/Meta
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
        // Selected team is already leading: safely open Confirm SOLD dialog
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

      // Alphanumeric typing -> Team Short-Name Search (e.g. CSK, RCB, MI)
      if (e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key) && teams.length > 0) {
        e.preventDefault();
        const nextChar = e.key.toUpperCase();
        const combined = (teamSearchBuffer + nextChar).slice(0, 8);
        let matchIdx = findTeamIndexByQuery(combined);
        let effectiveQuery = combined;

        // If combined doesn't match, retry starting fresh with the single newly typed letter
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
    queueOpen,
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

  const approvedPlayers = useMemo(
    () => players.filter((p) => p.registration_status === "APPROVED"),
    [players]
  );

  const filteredQueue = useMemo(() => {
    return approvedPlayers.filter((p) => {
      if (queueTab === "UPCOMING" && !["UPCOMING", "ON_BLOCK", "SKIPPED"].includes(p.auction_status))
        return false;
      if (queueTab === "SOLD" && p.auction_status !== "SOLD") return false;
      if (queueTab === "UNSOLD" && p.auction_status !== "UNSOLD") return false;
      if (queueSearch.trim()) {
        const q = queueSearch.toLowerCase();
        return (
          p.full_name.toLowerCase().includes(q) ||
          p.player_code.toLowerCase().includes(q) ||
          p.role_display.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [approvedPlayers, queueTab, queueSearch]);

  if (loading && !state) {
    return (
      <div className="min-h-screen auction-stadium-bg flex flex-col items-center justify-center p-6 text-[#f5f0e4]">
        <div className="w-12 h-12 rounded-full border-4 border-[#c89a45]/30 border-t-[#e6c276] animate-spin" />
        <p className="mt-4 font-display text-lg font-semibold text-[#f5f0e4]">
          Connecting to Live Auction Stadium...
        </p>
      </div>
    );
  }

  if (error || !state || !session || !settings) {
    return (
      <div className="min-h-screen auction-stadium-bg flex flex-col items-center justify-center p-6 text-center">
        <div className="auction-stage-card rounded-2xl p-8 max-w-md w-full">
          <AlertCircle className="w-11 h-11 text-red-600 mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-[#1c2421]">Auction Unavailable</h1>
          <p className="mt-2 text-sm text-[#5d564b]">{error || "Tournament not found."}</p>
          <button
            onClick={() => refreshState()}
            className="mt-5 px-5 py-2.5 rounded-lg btn-primary text-sm"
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
    <div className="min-h-screen lg:h-screen flex flex-col justify-between auction-stadium-bg text-[#1c2421] overflow-x-hidden lg:overflow-hidden">
      {/* TOP BAR — Broadcast Pavilion Header */}
      <header className="bg-[#13221e]/92 backdrop-blur-md border-b border-[#e6c276]/20 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 shrink-0 text-[#f5f0e4]">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {isAuthorizedOperator && !forcedPublic && (
            <Link
              to={`/dashboard/tournaments/${tournament.id}`}
              className="p-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 text-[#e8e0cf] transition shrink-0"
              title="Back to Tournament Management"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
          )}
          <div className="w-10 h-10 rounded-xl bg-[#1f4d3a] border border-[#e6c276]/40 flex items-center justify-center overflow-hidden shrink-0">
            <SafeImage
              src={tournamentLogo}
              alt={tournament.name}
              className="w-full h-full object-cover"
              fallback={<Trophy className="w-5 h-5 text-[#e6c276]" />}
            />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-xl font-extrabold text-[#faf6ec] truncate leading-tight">
              {tournament.name}
            </h1>
            <p className="text-xs text-[#c7bfa9] truncate">
              {tournament.season} • Base {formatCurrency(settings.default_base_price, sym)} • Step +
              {formatCurrency(tournamentIncrement, sym)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            title={connected ? "Real-time sync connected" : "Reconnecting..."}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide border ${
              isLive
                ? "bg-[#1f4d3a]/90 text-[#dff5e8] border-[#66b88e]/40"
                : "bg-white/10 text-[#e4dccb] border-white/15"
            }`}
          >
            {connected ? (
              <Radio className={`w-3.5 h-3.5 ${isLive ? "text-[#7ee0ac] animate-pulse" : ""}`} />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-[#e6c276]" />
            )}
            {isLive ? "LIVE" : session.status.replace("_", " ")}
          </span>

          <div className="hidden lg:flex items-center gap-2 px-3 py-1 rounded-lg bg-white/8 border border-white/15 text-xs font-semibold text-[#e8e0cf]">
            <span>R{session.current_round}</span>
            <span className="text-white/25">|</span>
            <span>
              Sold <strong className="text-[#e6c276]">{counts.sold_count}</strong>/
              {counts.total_players}
            </span>
            <span className="text-white/25">|</span>
            <span>
              Left <strong className="text-white">{counts.remaining_count}</strong>
            </span>
          </div>

          {isAuthorizedOperator && !forcedPublic && (
            <>
              <button
                type="button"
                onClick={copyPublicDisplayLink}
                title="Copy public viewer-only link"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-white/15 bg-white/8 hover:bg-white/15 text-xs font-semibold text-[#f3ede0] transition"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#7ee0ac]" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Share
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setHideControls((v) => !v)}
                title={hideControls ? "Show operator controls" : "Hide controls (viewer preview)"}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#e6c276]/35 bg-[#e6c276]/15 hover:bg-[#e6c276]/25 text-xs font-semibold text-[#f5e3b8] transition"
              >
                {hideControls ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{hideControls ? "Controls" : "Clean"}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle fullscreen"
            className="p-1.5 rounded-lg border border-white/15 bg-white/8 hover:bg-white/15 text-[#f3ede0] transition"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Subtle Floating Feedback Toast */}
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-20 right-5 z-50"
          >
            <div
              className={`px-4 py-2.5 rounded-xl shadow-xl border text-sm font-semibold flex items-center gap-2 ${
                notice.type === "ok"
                  ? "bg-[#eef6f1] border-[#9ec5b0] text-[#15402c]"
                  : "bg-red-50 border-red-300 text-red-900"
              }`}
            >
              {notice.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 text-[#1f4d3a] shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              {notice.text}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MAIN COMMON STADIUM AUCTION STAGE (Identical for Public Viewers & Operator) */}
      <main className="flex-1 min-h-0 flex items-center justify-center px-4 sm:px-6 py-2.5 overflow-y-auto">
        <div className="w-full max-w-5xl">
          <AnimatePresence mode="wait">
            {currentPlayer ? (
              <motion.div
                key={currentPlayer.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="auction-stage-card rounded-2xl overflow-hidden border-t-4 border-t-[#c89a45]"
              >
                <div className="grid grid-cols-1 md:grid-cols-12">
                  {/* Left: Player Portrait Showcase */}
                  <div className="md:col-span-5 bg-gradient-to-b from-[#ebe4d5] via-[#e5e9e2] to-[#dce5df] p-4 sm:p-5 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-[#dcd3c2]">
                    <div className="w-44 sm:w-52 max-h-[36vh] aspect-[3/4] rounded-2xl overflow-hidden bg-[#fdfcf9] border-2 border-[#fdfcf9] shadow-lg ring-1 ring-[#c89a45]/35">
                      <SafeImage
                        src={playerPhoto}
                        alt={currentPlayer.full_name}
                        className="w-full h-full object-cover object-top"
                        fallback={
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-b from-[#e4ece7] to-[#f4efe3] text-[#1f4d3a] font-display text-5xl font-bold">
                            {currentPlayer.full_name
                              .split(" ")
                              .map((n) => n[0])
                              .slice(0, 2)
                              .join("")}
                          </div>
                        }
                      />
                    </div>
                  </div>

                  {/* Right: Clear Player Information & Live Bid Display */}
                  <div className="md:col-span-7 p-4 sm:p-6 flex flex-col justify-between gap-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#1f4d3a] text-[#f5f0e4] text-xs font-bold tracking-wide">
                          {currentPlayer.player_code}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full surface-gold text-[#735116] text-xs font-semibold">
                          {currentPlayer.category_name || "Tournament Pool"}
                        </span>
                        {currentPlayer.is_overseas && (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-xs font-semibold">
                            Overseas
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-[#1a2420] leading-tight">
                        {currentPlayer.full_name}
                      </h2>

                      {/* Core Cricket Info Grid */}
                      <div className="mt-3 grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl surface-muted px-3.5 py-2">
                          <div className="text-[11px] font-medium text-[#645d51]">Playing Role</div>
                          <div className="text-sm sm:text-base font-bold text-[#1c2421]">
                            {currentPlayer.role_display}
                          </div>
                        </div>
                        <div className="rounded-xl surface-muted px-3.5 py-2">
                          <div className="text-[11px] font-medium text-[#645d51]">Age / City</div>
                          <div className="text-sm sm:text-base font-bold text-[#1c2421]">
                            {currentPlayer.age} yrs
                            {currentPlayer.city ? ` • ${currentPlayer.city}` : ""}
                          </div>
                        </div>
                        <div className="rounded-xl surface-muted px-3.5 py-2">
                          <div className="text-[11px] font-medium text-[#645d51]">Batting Hand</div>
                          <div className="text-sm sm:text-base font-bold text-[#1c2421]">
                            {currentPlayer.batting_style_display}
                          </div>
                        </div>
                        <div className="rounded-xl surface-muted px-3.5 py-2">
                          <div className="text-[11px] font-medium text-[#645d51]">Bowling Style</div>
                          <div className="text-sm sm:text-base font-bold text-[#1c2421]">
                            {currentPlayer.bowling_style_display}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Prominent Broadcast Current Bid & Leading Team Box */}
                    <div className="rounded-2xl bg-gradient-to-r from-[#e6efe9] via-[#f1ede2] to-[#f6eedc] border border-[#cfc4ad] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-[#5a5346]">
                          Base Price:{" "}
                          <span className="text-[#1c2421] font-bold">
                            {formatCurrency(currentPlayer.base_price, sym)}
                          </span>
                          <span className="mx-1.5 text-[#b5aa94]">•</span>
                          Step:{" "}
                          <span className="text-[#8c6520] font-bold">
                            +{formatCurrency(tournamentIncrement, sym)}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-bold uppercase tracking-wider text-[#1f4d3a]">
                          {highestBidder ? "Current Bid" : "Opening Bid"}
                        </div>
                        <motion.div
                          key={highestBidder ? session.current_bid : currentPlayer.base_price}
                          initial={{ scale: 1.07 }}
                          animate={{ scale: 1 }}
                          transition={{ duration: 0.18 }}
                          className="font-display text-3xl sm:text-4xl font-extrabold text-[#14231c] tracking-tight leading-none mt-1"
                        >
                          {formatCurrency(
                            highestBidder ? session.current_bid : currentPlayer.base_price,
                            sym
                          )}
                        </motion.div>
                      </div>

                      {/* Leading Team Crest & Short Name */}
                      <div className="sm:text-right flex sm:flex-col items-center sm:items-end gap-2.5 sm:gap-1">
                        {highestBidder ? (
                          <>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#735116] bg-[#fdfcf9] border border-[#d6b772] px-2.5 py-0.5 rounded-full">
                              Leading Team
                            </span>
                            <div className="flex items-center gap-2 mt-0.5">
                              <div className="w-11 h-11 rounded-full bg-[#fdfcf9] border-2 border-[#b3822c] p-0.5 flex items-center justify-center overflow-hidden shadow-sm shrink-0">
                                <SafeImage
                                  src={resolveMediaUrl(highestBidder.logo)}
                                  alt={highestBidder.short_name}
                                  className="w-full h-full object-cover rounded-full"
                                  fallback={
                                    <span className="font-display text-xs font-extrabold text-[#1f4d3a]">
                                      {highestBidder.short_name}
                                    </span>
                                  }
                                />
                              </div>
                              <div className="font-display text-2xl font-extrabold text-[#1c2421]">
                                {highestBidder.short_name}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="px-3.5 py-2 rounded-xl bg-[#fdfcf9] border border-[#d8cebc] text-sm font-semibold text-[#5d564b]">
                            Waiting for opening bid
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : showSoldOverlay ? (
              <motion.div
                key="sold-card"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="auction-stage-card rounded-3xl p-8 sm:p-10 text-center border-2 border-[#c89a45]"
              >
                <span className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-[#1f4d3a] text-[#f6e3b6] font-display text-sm font-bold uppercase tracking-widest">
                  <CheckCircle2 className="w-4 h-4" /> SOLD
                </span>
                <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-8">
                  <div className="flex flex-col items-center">
                    <div className="w-36 aspect-[3/4] rounded-2xl overflow-hidden bg-[#eee8db] border-2 border-[#fdfcf9] shadow-md">
                      <SafeImage
                        src={resolveMediaUrl(session.last_action_payload?.player?.photo)}
                        alt={session.last_action_payload?.player?.full_name || "Player"}
                        className="w-full h-full object-cover object-top"
                        fallback={
                          <div className="w-full h-full flex items-center justify-center font-display text-4xl font-bold text-[#1f4d3a]">
                            {session.last_action_payload?.player?.full_name?.[0]}
                          </div>
                        }
                      />
                    </div>
                    <div className="mt-3 font-display text-2xl font-bold text-[#1c2421]">
                      {session.last_action_payload?.player?.full_name}
                    </div>
                    <div className="text-sm text-[#5d564b]">
                      {session.last_action_payload?.player?.player_code} •{" "}
                      {session.last_action_payload?.player?.role_display}
                    </div>
                  </div>

                  <div className="text-center">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#645d51]">
                      Final Sold Price
                    </div>
                    <div className="font-display text-4xl sm:text-5xl font-extrabold text-[#1f4d3a] mt-1">
                      {formatCurrency(session.last_action_payload?.final_price, sym)}
                    </div>
                    <div className="mt-4 inline-flex items-center gap-3 px-5 py-2.5 rounded-2xl surface-gold shadow-sm">
                      <div className="w-11 h-11 rounded-full bg-[#fdfcf9] border border-[#c89a45] p-1 overflow-hidden flex items-center justify-center">
                        <SafeImage
                          src={resolveMediaUrl(session.last_action_payload?.team?.logo)}
                          alt={session.last_action_payload?.team?.short_name || "Team"}
                          className="w-full h-full object-cover rounded-full"
                          fallback={
                            <span className="font-display font-bold text-[#1f4d3a]">
                              {session.last_action_payload?.team?.short_name}
                            </span>
                          }
                        />
                      </div>
                      <span className="font-display text-2xl font-extrabold text-[#1c2421]">
                        {session.last_action_payload?.team?.short_name}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : showUnsoldOverlay ? (
              <motion.div
                key="unsold-card"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="auction-stage-card rounded-3xl p-8 sm:p-10 text-center border-2 border-red-300"
              >
                <span className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-red-600 text-white font-display text-sm font-bold uppercase tracking-widest">
                  <XCircle className="w-4 h-4" /> UNSOLD
                </span>
                <h2 className="mt-4 font-display text-3xl font-extrabold text-[#1c2421]">
                  {session.last_action_payload?.player?.full_name}
                </h2>
                <p className="mt-1 text-base text-[#5a5346]">
                  {session.last_action_payload?.player?.player_code} •{" "}
                  {session.last_action_payload?.player?.role_display} • Base Price{" "}
                  {formatCurrency(session.last_action_payload?.player?.base_price, sym)}
                </p>
                <p className="mt-3 text-sm text-[#6d6659]">
                  Player moved to the unsold pool for re-auction if enabled.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="standby-card"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="auction-stage-card rounded-3xl p-10 text-center border-t-4 border-t-[#c89a45]"
              >
                <div className="w-16 h-16 rounded-2xl bg-[#1f4d3a] border border-[#e6c276]/40 flex items-center justify-center mx-auto mb-4 shadow-sm">
                  <Trophy className="w-8 h-8 text-[#e6c276]" />
                </div>
                <h2 className="font-display text-3xl font-extrabold text-[#1c2421]">
                  {tournament.name}
                </h2>
                <p className="mt-2 text-base text-[#5a5346]">
                  {session.status === "COMPLETED"
                    ? "Auction completed. Thank you for participating!"
                    : "Waiting for the auction operator to bring the next player on stage."}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* INTEGRATED OPERATOR CONTROLS (Visible ONLY to Authorized Operators) */}
      {showOperatorControls && (
        <section className="bg-[#f8f5ed]/97 backdrop-blur-md border-t border-[#d8cebc] px-4 sm:px-6 py-2.5 shrink-0">
          <div className="max-w-7xl mx-auto flex flex-col gap-2">
            {/* Row 1: Selected Team Info + Live Short-Name Search Indicator + Tournament-Increment Bid Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 surface-muted rounded-xl px-3.5 py-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      teams.length > 0 &&
                      setSelectedTeamIndex((prev) => (prev - 1 + teams.length) % teams.length)
                    }
                    className="p-1.5 rounded-lg btn-secondary"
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
                    className="p-1.5 rounded-lg btn-secondary"
                    title="Next Team (Right Arrow)"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {selectedTeam ? (
                  <div className="flex items-center gap-2.5 text-sm flex-wrap">
                    <span className="px-2.5 py-1 rounded-lg bg-[#1f4d3a] text-[#f5f0e4] font-display font-bold">
                      {selectedTeam.short_name}
                    </span>
                    <span className="text-[#565044]">
                      Purse:{" "}
                      <strong className="text-[#1c2421]">
                        {formatCurrency(selectedTeam.remaining_purse, sym)}
                      </strong>
                    </span>
                    <span className="hidden sm:inline text-[#c9bfa9]">|</span>
                    <span className="hidden sm:inline text-[#565044]">
                      Max Bid:{" "}
                      <strong className="text-[#1f4d3a]">
                        {formatCurrency(selectedTeam.max_bid_allowed, sym)}
                      </strong>
                    </span>
                    <span className="hidden md:inline text-[#c9bfa9]">|</span>
                    <span className="hidden md:inline text-[#565044]">
                      Squad:{" "}
                      <strong>
                        {selectedTeam.players_purchased}/{selectedTeam.squad_size}
                      </strong>
                    </span>
                  </div>
                ) : (
                  <span className="text-sm text-[#645d51]">No approved teams</span>
                )}

                {/* Instant Keyboard Team Short-Name Search Feedback Pill */}
                {teamSearchBuffer && (
                  <span className="px-2.5 py-1 rounded-lg surface-gold text-xs font-bold text-[#6d4d17] inline-flex items-center gap-1.5">
                    Typing: <span className="font-mono uppercase">{teamSearchBuffer}</span>
                    {teamSearchMatchedName ? ` → ${teamSearchMatchedName}` : " (no match)"}
                  </span>
                )}
              </div>

              {/* Tournament-Increment Up/Down + Exact Override + Bid Button */}
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex rounded-lg border border-[#cfc6b5] overflow-hidden bg-[#fdfcf9]">
                  <button
                    type="button"
                    disabled={busy || !highestBidder || (currentPlayer ? session.current_bid <= currentPlayer.base_price : true)}
                    onClick={handleBidDownAction}
                    title={`Decrease Bid by ${formatCurrency(tournamentIncrement, sym)} (Down Arrow)`}
                    className="px-2.5 py-1.5 hover:bg-[#efe9dc] text-[#2a3630] text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <Minus className="w-3.5 h-3.5" /> {formatCurrency(tournamentIncrement, sym)}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !currentPlayer}
                    onClick={handleBidUpAction}
                    title={`Increase Bid by ${formatCurrency(tournamentIncrement, sym)} (Up Arrow)`}
                    className="px-2.5 py-1.5 hover:bg-[#e7efe9] border-l border-[#cfc6b5] text-[#1f4d3a] text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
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
                  className="w-24 px-2.5 py-1.5 rounded-lg bg-[#fdfcf9] border border-[#cfc6b5] text-xs text-[#1c2421] focus:outline-none focus:border-[#1f4d3a]"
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
                  className="px-3.5 py-1.5 rounded-lg btn-primary text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <Gavel className="w-4 h-4" />
                  Bid {formatCurrency(targetBidAmount, sym)}
                  {selectedTeam ? ` (${selectedTeam.short_name})` : ""}
                </button>
              </div>
            </div>

            {/* Row 2: Main Operator Actions + Compact Keyboard Shortcut Guide */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {!isLive && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction("start", {}, "Auction started!")}
                    className="px-3.5 py-1.5 rounded-lg btn-primary text-xs sm:text-sm inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" /> Start Auction
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction("next-player", {}, "Next player loaded")}
                  className="px-3.5 py-1.5 rounded-lg bg-[#23322c] hover:bg-[#192420] text-[#faf6ec] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <SkipForward className="w-3.5 h-3.5" /> Next Player
                </button>

                <button
                  type="button"
                  onClick={() => setQueueOpen(true)}
                  className="px-3 py-1.5 rounded-lg btn-secondary text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5 text-[#1f4d3a]" /> Queue ({counts.remaining_count})
                </button>

                {/* Keyboard Shortcut Guide */}
                <div className="hidden xl:inline-flex items-center gap-2 ml-2 px-3 py-1 rounded-lg bg-[#efe9dc] border border-[#dcd2be] text-[11px] font-medium text-[#4d463a]">
                  <Keyboard className="w-3.5 h-3.5 text-[#8c6520] shrink-0" />
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-[#fdfcf9] border border-[#cfc6b5] font-mono text-[10px]">
                      ←
                    </kbd>
                    <kbd className="px-1 py-0.5 rounded bg-[#fdfcf9] border border-[#cfc6b5] font-mono text-[10px] ml-0.5">
                      →
                    </kbd>{" "}
                    Team
                  </span>
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-[#fdfcf9] border border-[#cfc6b5] font-mono text-[10px]">
                      CSK
                    </kbd>{" "}
                    Type Code
                  </span>
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-[#fdfcf9] border border-[#cfc6b5] font-mono text-[10px]">
                      ↑
                    </kbd>{" "}
                    +{formatCurrency(tournamentIncrement, sym)}
                  </span>
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-[#fdfcf9] border border-[#cfc6b5] font-mono text-[10px]">
                      ↓
                    </kbd>{" "}
                    -{formatCurrency(tournamentIncrement, sym)}
                  </span>
                  <span>
                    <kbd className="px-1 py-0.5 rounded bg-[#fdfcf9] border border-[#cfc6b5] font-mono text-[10px]">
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
                  className="px-4 py-1.5 rounded-lg bg-[#1f4d3a] hover:bg-[#163a2b] text-[#f5e3b8] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-40 shadow-xs"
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
                  className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <XCircle className="w-4 h-4" /> Unsold
                </button>

                <button
                  type="button"
                  disabled={busy || !currentPlayer}
                  onClick={() => runAction("skip", {}, "Player skipped")}
                  className="px-2.5 py-1.5 rounded-lg btn-secondary text-xs sm:text-sm inline-flex items-center gap-1"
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
                  className="px-2.5 py-1.5 rounded-lg btn-secondary text-xs sm:text-sm inline-flex items-center gap-1"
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
                  className="px-2.5 py-1.5 rounded-lg surface-gold hover:bg-[#efe3c6] text-[#6d4d17] text-xs sm:text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-40"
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
                  className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <Power className="w-3.5 h-3.5" /> End
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* COMPACT HORIZONTAL TEAM FOOTER (Team Logos & Short Names ONLY) */}
      <footer className="bg-[#13221e]/94 backdrop-blur-md border-t border-[#e6c276]/20 px-4 sm:px-6 py-2.5 shrink-0">
        <div className="max-w-7xl mx-auto flex items-center gap-3">
          <div className="flex-1 flex items-center gap-2.5 overflow-x-auto py-0.5">
            {teams.length === 0 ? (
              <div className="text-sm text-[#c7bfa9]">No approved teams registered yet.</div>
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
                    className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl border shrink-0 transition-all ${
                      isLeading
                        ? "bg-[#f6eedc] border-[#d4a648] ring-2 ring-[#e6c276]/70 shadow-md"
                        : isSelected
                        ? "bg-[#e7efe9] border-[#5aa67e] ring-2 ring-[#6ec295]/55 shadow-md"
                        : "bg-white/10 border-white/15 hover:bg-white/15"
                    } ${showOperatorControls ? "cursor-pointer" : "cursor-default"}`}
                  >
                    <div className="w-8 h-8 rounded-full bg-[#fdfcf9] border border-[#d6ccb8] p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                      <SafeImage
                        src={logo}
                        alt={t.short_name}
                        className="w-full h-full object-cover rounded-full"
                        fallback={
                          <span className="font-display text-[11px] font-extrabold text-[#1f4d3a]">
                            {t.short_name}
                          </span>
                        }
                      />
                    </div>
                    <span
                      className={`font-display text-sm sm:text-base font-extrabold tracking-wide ${
                        isLeading
                          ? "text-[#6d4d17]"
                          : isSelected
                          ? "text-[#143928]"
                          : "text-[#f5f0e4]"
                      }`}
                    >
                      {t.short_name}
                    </span>
                    {isLeading && (
                      <span
                        className="w-2 h-2 rounded-full bg-[#b3822c] shrink-0"
                        title="Leading Team"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </footer>

      {/* SLIDE-OVER PLAYER QUEUE DRAWER (Operator Only) */}
      <AnimatePresence>
        {queueOpen && isAuthorizedOperator && (
          <div className="fixed inset-0 z-50 flex justify-end bg-[#0e1a16]/55 backdrop-blur-xs">
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.2 }}
              className="bg-[#faf8f3] w-full max-w-md h-full shadow-2xl border-l border-[#d8cebc] flex flex-col"
            >
              <div className="p-4 border-b border-[#dfd7c7] flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#1c2421]">Player Queue</h3>
                  <p className="text-xs text-[#615a4d]">Select any player to bring onto the stage</p>
                </div>
                <button
                  type="button"
                  onClick={() => setQueueOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-[#ebe5d8] text-[#5c564b]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 border-b border-[#dfd7c7] space-y-2.5">
                <div className="grid grid-cols-3 gap-1 bg-[#eae4d6] p-1 rounded-lg">
                  {(["UPCOMING", "SOLD", "UNSOLD"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setQueueTab(tab)}
                      className={`py-1.5 rounded-md text-xs font-semibold transition ${
                        queueTab === tab
                          ? "bg-[#fdfcf9] text-[#173c2d] shadow-xs"
                          : "text-[#5a5346] hover:text-[#1c2421]"
                      }`}
                    >
                      {tab === "UPCOMING" ? "Queue" : tab}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#7c7467] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={queueSearch}
                    onChange={(e) => setQueueSearch(e.target.value)}
                    placeholder="Search player name or serial..."
                    className="field-input pl-9 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {filteredQueue.length === 0 ? (
                  <div className="text-center py-10 text-sm text-[#615a4d]">No players found.</div>
                ) : (
                  filteredQueue.map((p) => {
                    const isCurrent = p.id === currentPlayer?.id;
                    const pPhoto = resolveMediaUrl(p.photo);
                    return (
                      <div
                        key={p.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                          isCurrent
                            ? "surface-sage"
                            : "bg-[#fdfcf9] border-[#dfd7c7] hover:border-[#bfb5a2]"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-12 rounded-lg surface-muted overflow-hidden shrink-0">
                            <SafeImage
                              src={pPhoto}
                              alt={p.full_name}
                              className="w-full h-full object-cover object-top"
                              fallback={
                                <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#1f4d3a]">
                                  {p.full_name[0]}
                                </div>
                              }
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#1c2421] truncate">
                              <span className="text-[#1f4d3a] font-mono text-xs mr-1.5">
                                {p.player_code}
                              </span>
                              {p.full_name}
                            </div>
                            <div className="text-xs text-[#615a4d] truncate">
                              {p.role_display} • Base {formatCurrency(p.base_price, sym)}
                            </div>
                            {p.auction_status === "SOLD" && (
                              <div className="text-xs font-semibold text-[#1f4d3a]">
                                Sold → {p.sold_to_team_name} ({formatCurrency(p.sold_price, sym)})
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {p.auction_status === "SOLD" ? (
                            <span className="px-2.5 py-1 rounded-md surface-sage text-[#173c2d] text-xs font-bold">
                              SOLD
                            </span>
                          ) : p.auction_status === "UNSOLD" ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                runAction("reauction", { player_id: p.id }, "Moved back to queue");
                              }}
                              className="px-2.5 py-1.5 rounded-lg btn-secondary text-xs inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Re-bid
                            </button>
                          ) : isCurrent ? (
                            <span className="px-2.5 py-1 rounded-md bg-[#1f4d3a] text-[#f5e3b8] text-xs font-bold">
                              ON STAGE
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                runAction(
                                  "select-player",
                                  { player_id: p.id },
                                  `${p.full_name} brought on stage`
                                );
                                setQueueOpen(false);
                              }}
                              className="px-3 py-1.5 rounded-lg btn-primary text-xs inline-flex items-center gap-1"
                            >
                              <Play className="w-3 h-3" /> Bring
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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
