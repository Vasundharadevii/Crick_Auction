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
  Play,
  Pause,
  SkipForward,
  Shuffle,
  Undo2,
  Redo2,
  Plus,
  Minus,
  Award,
  Hash,
  X,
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
  const [pnoInput, setPnoInput] = useState<string>("");
  const [rtmModalOpen, setRtmModalOpen] = useState<boolean>(false);
  const [rtmTeamId, setRtmTeamId] = useState<number | null>(null);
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
        if (rtmModalOpen) {
          e.preventDefault();
          setRtmModalOpen(false);
          return;
        }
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

      if (rtmModalOpen) return;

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
    rtmModalOpen,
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

  const handleLoadByPno = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = pnoInput.trim().toUpperCase();
    if (!raw) return;
    const numeric = /^\d+$/.test(raw) ? parseInt(raw, 10) : null;
    const approved = players.filter((p) => p.registration_status === "APPROVED");

    const matched = approved.find((p) => {
      const code = (p.player_code || "").toUpperCase();
      if (code === raw) return true;
      if (numeric !== null) {
        const trailingMatch = code.match(/(\d+)$/);
        if (trailingMatch && parseInt(trailingMatch[1], 10) === numeric) return true;
        if (p.auction_order === numeric || p.id === numeric) return true;
      }
      return code.endsWith(raw);
    });

    if (!matched) {
      showToast("err", `No approved player found for P.No "${raw}".`);
      return;
    }
    if (matched.auction_status === "SOLD") {
      showToast("err", `${matched.player_code} (${matched.full_name}) is already SOLD.`);
      return;
    }
    setPnoInput("");
    runAction(
      "select-player",
      { player_id: matched.id },
      `Loaded ${matched.player_code} — ${matched.full_name}`
    );
  };

  const openConfirmUnsold = () => {
    if (!currentPlayer) return;
    setConfirmState({
      open: true,
      title: "Mark Player UNSOLD",
      message: `Mark ${currentPlayer.full_name} (${currentPlayer.player_code}) as UNSOLD?`,
      confirmLabel: "Mark Unsold",
      variant: "danger",
      action: async () => {
        setConfirmState(null);
        await runAction("unsold", {}, `${currentPlayer.full_name} marked UNSOLD`);
      },
    });
  };

  const openConfirmUndo = () => {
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
    });
  };

  const handleRedoAction = () => {
    runAction("redo", {}, "Last action redone");
  };

  const rtmMatchPrice = currentPlayer
    ? session.current_bid > 0
      ? session.current_bid
      : currentPlayer.base_price
    : 0;

  const handleOpenRtmModal = () => {
    if (!currentPlayer) return;
    const defaultTeam =
      selectedTeam ||
      teams.find((t) => t.team_id !== highestBidder?.team_id && t.max_bid_allowed >= rtmMatchPrice) ||
      teams[0] ||
      null;
    setRtmTeamId(defaultTeam ? defaultTeam.team_id : null);
    setRtmModalOpen(true);
  };

  const handleConfirmRtm = async () => {
    if (!currentPlayer || !rtmTeamId) return;
    const chosen = teams.find((t) => t.team_id === rtmTeamId);
    setRtmModalOpen(false);
    await runAction(
      "rtm",
      { team_id: rtmTeamId },
      `RTM! ${currentPlayer.full_name} → ${chosen?.short_name || "Team"} at ${formatCurrency(
        rtmMatchPrice,
        sym
      )}`
    );
  };

  const canUndoAction = Boolean(session.can_undo ?? (Boolean(currentPlayer && highestBidder) || !currentPlayer));
  const canRedoAction = Boolean(session.can_redo);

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
      {/* BALANCED 3-COLUMN LIVE AUCTION STAGE + FLOATING LIVE CONTROLS         */}
      {/* Left & Right Boxes Same Size | Center Gold Portrait Slightly Bigger   */}
      {/* ===================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center overflow-y-auto lg:overflow-hidden">
        <div className="w-full max-w-[1520px] mx-auto px-4 sm:px-6 xl:px-8 py-2.5 flex flex-col items-center justify-center gap-3.5">
          <AnimatePresence mode="wait">
            {currentPlayer ? (
              <motion.div
                key={currentPlayer.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="w-full grid grid-cols-1 lg:grid-cols-[325px_auto_325px] xl:grid-cols-[345px_auto_345px] justify-center gap-5 xl:gap-7 items-center"
              >
                {/* --------------------------------------------------------- */}
                {/* LEFT BOX — CURRENT BID / POINTS & LEADING FRANCHISE       */}
                {/* (Matched Exact Width & Height with Right Box)             */}
                {/* --------------------------------------------------------- */}
                <section className="order-2 lg:order-1 w-full lg:h-[420px] xl:h-[440px] ipl-glass-panel rounded-2xl p-4 xl:p-5 flex flex-col justify-between gap-2.5">
                  {/* Current Bid / Points Highlight + Direct Bid Controls */}
                  <div className="ipl-bid-panel rounded-xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
                        {highestBidder ? "Current Points / Bid" : "Opening Points"}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-950/70 border border-blue-300/25 text-[11px] font-semibold text-blue-100 tabular-nums">
                        +{formatCurrency(tournamentIncrement, sym)}
                      </span>
                    </div>

                    <motion.div
                      key={highestBidder ? session.current_bid : currentPlayer.base_price}
                      initial={{ scale: 1.06 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.2 }}
                      className="font-display text-3xl xl:text-[2.35rem] font-extrabold text-white tracking-tight leading-none tabular-nums"
                    >
                      {formatCurrency(
                        highestBidder ? session.current_bid : currentPlayer.base_price,
                        sym
                      )}
                    </motion.div>

                    {/* Direct Organizer Bid / Points Buttons right inside Bid Box */}
                    {canOperate && (
                      <div className="pt-2 border-t border-blue-300/20 space-y-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy || !highestBidder}
                            onClick={handleBidDownAction}
                            title={`Decrease bid by ${formatCurrency(tournamentIncrement, sym)}`}
                            className="h-8 w-8 rounded-lg bg-[#0d224e] hover:bg-blue-800 border border-blue-300/35 text-white flex items-center justify-center transition disabled:opacity-35 shrink-0"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={busy || !selectedTeam || (highestBidder?.team_id === selectedTeam.team_id ? false : !selectedTeamCanBid)}
                            onClick={() => {
                              if (selectedTeam && highestBidder?.team_id === selectedTeam.team_id) {
                                handleBidUpAction();
                              } else {
                                handlePlaceBidForSelected();
                              }
                            }}
                            title="Place bid for selected team (or press Up Arrow / Enter)"
                            className="flex-1 h-8 px-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 border border-amber-400/60 text-white font-display text-xs font-extrabold tracking-wide flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-40 truncate"
                          >
                            <Gavel className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <span className="truncate">
                              {selectedTeam
                                ? highestBidder?.team_id === selectedTeam.team_id
                                  ? `Raise ${selectedTeam.short_name}`
                                  : `Bid ${selectedTeam.short_name} • ${formatCurrency(targetBidAmount, sym)}`
                                : "Select Team"}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={busy}
                            onClick={handleBidUpAction}
                            title={`Increase bid by ${formatCurrency(tournamentIncrement, sym)}`}
                            className="h-8 w-8 rounded-lg bg-[#0d224e] hover:bg-blue-800 border border-amber-400/50 text-amber-300 flex items-center justify-center transition disabled:opacity-35 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            value={exactBidInput}
                            onChange={(e) => setExactBidInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && selectedTeamCanBid) {
                                e.preventDefault();
                                handlePlaceBidForSelected();
                              }
                            }}
                            placeholder="Custom points..."
                            className="flex-1 min-w-0 h-7 px-2.5 rounded-lg bg-[#081736]/90 border border-blue-300/30 text-xs text-white placeholder:text-blue-200/55 focus:outline-none focus:border-amber-400"
                          />
                          <button
                            type="button"
                            disabled={!selectedTeamCanBid || exactBidInput.trim() === ""}
                            onClick={handlePlaceBidForSelected}
                            className="h-7 px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[11px] uppercase tracking-wider transition disabled:opacity-35 shrink-0"
                          >
                            Bid
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Leading / Selected Franchise Details */}
                  <div className="space-y-3 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200/80 mb-2">
                        {highestBidder ? "Leading Franchise" : "Selected Franchise"}
                      </div>

                      {featuredTeam ? (
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-full bg-[#0a193a] border-2 border-amber-400/70 p-0.5 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                            <SafeImage
                              src={resolveMediaUrl(featuredTeam.logo)}
                              alt={featuredTeam.short_name}
                              className="w-full h-full object-cover rounded-full"
                              fallback={
                                <span className="font-display text-xs font-extrabold text-amber-300">
                                  {featuredTeam.short_name}
                                </span>
                              }
                            />
                          </div>
                          <div className="min-w-0">
                            <span className="inline-block px-2 py-0.5 rounded bg-blue-600/50 border border-blue-300/35 text-[10px] font-extrabold text-white tracking-wider">
                              {featuredTeam.short_name}
                            </span>
                            <h3 className="mt-0.5 font-display text-base font-extrabold text-white leading-tight truncate">
                              {featuredTeam.team_name}
                            </h3>
                          </div>
                        </div>
                      ) : (
                        <div className="py-4 px-3 rounded-xl border border-dashed border-blue-300/30 bg-blue-950/35 text-center">
                          <Gavel className="w-5 h-5 text-amber-300 mx-auto mb-1" />
                          <p className="text-xs font-semibold text-white">Waiting for Opening Bid</p>
                          <p className="text-[11px] text-blue-200/75 mt-0.5">
                            Opens at {formatCurrency(currentPlayer.base_price, sym)}
                          </p>
                        </div>
                      )}
                    </div>

                    {featuredTeam && (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="ipl-detail-tile rounded-xl px-2.5 py-2">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                              Points Left
                            </div>
                            <div className="font-display text-sm xl:text-base font-extrabold text-amber-300 mt-0.5 tabular-nums truncate">
                              {formatCurrency(featuredTeam.remaining_purse, sym)}
                            </div>
                          </div>
                          <div className="ipl-detail-tile rounded-xl px-2.5 py-2">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                              Squad
                            </div>
                            <div className="font-display text-sm xl:text-base font-extrabold text-white mt-0.5 tabular-nums">
                              {featuredTeam.players_purchased} / {featuredTeam.squad_size}
                              <span className="block text-[10px] font-medium text-blue-200/75">
                                {Math.max(0, featuredTeam.squad_size - featuredTeam.players_purchased)} left
                              </span>
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="flex justify-between text-[10px] text-blue-200/80 mb-1">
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
                      </div>
                    )}
                  </div>
                </section>

                {/* --------------------------------------------------------- */}
                {/* CENTER — SHINY GOLD RECTANGULAR PLAYER SPOTLIGHT          */}
                {/* (Slightly Bigger Than Left & Right Boxes — Balanced Hero) */}
                {/* --------------------------------------------------------- */}
                <section className="order-1 lg:order-2 flex flex-col items-center justify-center relative py-1">
                  {/* Soft Stadium Spotlight Aura behind Rectangular Portrait */}
                  <div className="pointer-events-none absolute w-[360px] h-[440px] xl:w-[410px] xl:h-[490px] rounded-[40px] ipl-spotlight-halo blur-2xl" />

                  {/* Category + P.No Pill Floating Tastefully Above Portrait */}
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.06, duration: 0.22 }}
                    className="relative z-10 mb-2.5 flex items-center gap-2"
                  >
                    <span className="px-2.5 py-0.5 rounded-full bg-[#0a1c44]/85 border border-amber-400/50 font-mono text-[11px] font-extrabold text-amber-200 tracking-wider">
                      P.No {currentPlayer.player_code}
                    </span>
                    <span
                      className={`px-3 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-[0.14em] border backdrop-blur-md ${tierInfo.cls}`}
                    >
                      {tierInfo.text}
                    </span>
                    {currentPlayer.is_overseas && (
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-900/75 border border-blue-300/40 text-blue-100 text-[11px] font-bold uppercase tracking-wider">
                        Overseas
                      </span>
                    )}
                  </motion.div>

                  {/* Large Rectangular Animated Shiny Metallic Gold Player Photo Frame */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                    className="relative z-10 ipl-gold-rect-frame"
                  >
                    <div className="ipl-gold-rect-inner">
                      <div className="ipl-gold-rect-glint w-[280px] h-[345px] sm:w-[305px] sm:h-[375px] lg:w-[340px] lg:h-[425px] xl:w-[375px] xl:h-[465px] rounded-[15px] overflow-hidden bg-gradient-to-b from-[#17397d] to-[#0a1c44] relative">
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
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#07132c]/60 to-transparent" />
                      </div>
                    </div>
                  </motion.div>

                  {/* Prominent Player Name + Clean Role & Batting Hand Labels */}
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08, duration: 0.25 }}
                    className="relative z-10 mt-3 text-center px-2"
                  >
                    <h2 className="font-display text-2xl sm:text-3xl xl:text-[2.2rem] font-extrabold tracking-tight text-white leading-tight drop-shadow-[0_3px_18px_rgba(4,12,32,0.92)]">
                      {currentPlayer.full_name}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center justify-center gap-2">
                      <span className="px-3.5 py-0.5 rounded-full bg-blue-700/80 border border-blue-300/45 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-md">
                        {currentPlayer.role_display}
                      </span>
                      <span className="px-3 py-0.5 rounded-full bg-[#0c1e46]/85 border border-amber-400/40 text-xs font-semibold text-blue-100 backdrop-blur-md">
                        {currentPlayer.batting_style_display}
                      </span>
                    </div>
                  </motion.div>
                </section>

                {/* --------------------------------------------------------- */}
                {/* RIGHT BOX — STRUCTURED PLAYER DETAILS                     */}
                {/* (Matched Exact Width & Height with Left Box)              */}
                {/* --------------------------------------------------------- */}
                <section className="order-3 w-full lg:h-[420px] xl:h-[440px] ipl-glass-panel rounded-2xl p-4 xl:p-5 flex flex-col justify-between gap-2">
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-blue-300/20">
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">
                        Player Details
                      </div>
                      <h3 className="mt-0.5 font-display text-lg font-extrabold text-white truncate">
                        {currentPlayer.full_name}
                      </h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-blue-950/85 border border-amber-400/40 font-mono text-xs font-extrabold text-amber-200 shrink-0">
                      P.No {currentPlayer.player_code}
                    </span>
                  </div>

                  {/* Base Price / Points Highlight */}
                  <div className="rounded-xl bg-blue-900/55 border border-amber-400/35 px-3.5 py-2 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                      Base Points
                    </span>
                    <span className="font-display text-xl font-extrabold text-amber-300 tabular-nums">
                      {formatCurrency(currentPlayer.base_price, sym)}
                    </span>
                  </div>

                  {/* Well-Spaced Cricket Profile Grid */}
                  <div className="grid grid-cols-2 gap-2 flex-1 content-center">
                    <div className="ipl-detail-tile rounded-xl px-2.5 py-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        P.No
                      </div>
                      <div className="text-xs xl:text-sm font-bold text-white font-mono mt-0.5 truncate">
                        {currentPlayer.player_code || "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-2.5 py-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Category
                      </div>
                      <div className="text-xs xl:text-sm font-bold text-amber-300 mt-0.5 truncate">
                        {currentPlayer.category_tier_display || currentPlayer.category_name || "Silver"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-2.5 py-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Role
                      </div>
                      <div className="text-xs xl:text-sm font-bold text-white mt-0.5 truncate">
                        {currentPlayer.role_display || "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-2.5 py-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Batting
                      </div>
                      <div className="text-xs xl:text-sm font-bold text-white mt-0.5 truncate">
                        {currentPlayer.batting_style_display || "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-2.5 py-1.5 col-span-2">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Bowling Style
                      </div>
                      <div className="text-xs xl:text-sm font-bold text-white mt-0.5 truncate">
                        {currentPlayer.bowling_style_display || "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-2.5 py-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        Age
                      </div>
                      <div className="text-xs xl:text-sm font-bold text-white mt-0.5">
                        {currentPlayer.age ? `${currentPlayer.age} yrs` : "—"}
                      </div>
                    </div>
                    <div className="ipl-detail-tile rounded-xl px-2.5 py-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-blue-200/75">
                        City
                      </div>
                      <div className="text-xs xl:text-sm font-bold text-white mt-0.5 truncate">
                        {currentPlayer.city || "—"}
                      </div>
                    </div>
                  </div>

                  {hasCareerStats ? (
                    <div className="pt-2 border-t border-blue-300/20 grid grid-cols-4 gap-1.5 text-center">
                      <div className="ipl-detail-tile rounded-lg py-1">
                        <div className="text-[9px] text-blue-200/75 uppercase">Mat</div>
                        <div className="font-display text-xs xl:text-sm font-bold text-white">
                          {currentPlayer.matches}
                        </div>
                      </div>
                      <div className="ipl-detail-tile rounded-lg py-1">
                        <div className="text-[9px] text-blue-200/75 uppercase">Runs</div>
                        <div className="font-display text-xs xl:text-sm font-bold text-white">
                          {currentPlayer.runs}
                        </div>
                      </div>
                      <div className="ipl-detail-tile rounded-lg py-1">
                        <div className="text-[9px] text-blue-200/75 uppercase">Wkts</div>
                        <div className="font-display text-xs xl:text-sm font-bold text-white">
                          {currentPlayer.wickets}
                        </div>
                      </div>
                      <div className="ipl-detail-tile rounded-lg py-1">
                        <div className="text-[9px] text-blue-200/75 uppercase">SR</div>
                        <div className="font-display text-xs xl:text-sm font-bold text-amber-300">
                          {currentPlayer.strike_rate > 0 ? currentPlayer.strike_rate : "—"}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-blue-300/20 flex items-center justify-between text-xs text-blue-200/80">
                      <span>Round {session.current_round}</span>
                      <span className="font-semibold text-amber-300">
                        Remaining Queue: {counts.remaining_count}
                      </span>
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
                className="w-full max-w-4xl mx-auto ipl-glass-panel rounded-3xl p-7 sm:p-9 text-center border-2 border-emerald-400/70 relative overflow-hidden"
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.22),transparent_60%)]" />
                <div className="relative z-10 flex items-center justify-center gap-3 flex-wrap">
                  <motion.span
                    initial={{ scale: 1.35, rotate: -4 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 16 }}
                    className="inline-flex items-center gap-2 px-7 py-2 rounded-full bg-emerald-500 text-white font-display text-base font-extrabold uppercase tracking-[0.26em] shadow-[0_0_28px_rgba(16,185,129,0.55)]"
                  >
                    <CheckCircle2 className="w-5 h-5" /> SOLD <Sparkles className="w-4 h-4 text-amber-200" />
                  </motion.span>
                  {session.last_action_payload?.is_rtm && (
                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-400 text-slate-950 font-display text-sm font-extrabold uppercase tracking-[0.18em] shadow-lg">
                      <Award className="w-4 h-4" /> RTM MATCHED
                    </span>
                  )}
                </div>

                <div className="relative z-10 mt-6 flex flex-col sm:flex-row items-center justify-center gap-8 sm:gap-12">
                  <div className="flex flex-col items-center">
                    <div className="ipl-gold-rect-frame">
                      <div className="ipl-gold-rect-inner">
                        <div className="w-40 h-48 rounded-[14px] overflow-hidden bg-blue-950">
                          <SafeImage
                            src={resolveMediaUrl(session.last_action_payload?.player?.photo)}
                            alt={session.last_action_payload?.player?.full_name || "Player"}
                            className="w-full h-full object-cover object-top"
                            fallback={
                              <div className="w-full h-full flex items-center justify-center font-display text-5xl font-extrabold text-amber-100">
                                {session.last_action_payload?.player?.full_name?.[0]}
                              </div>
                            }
                          />
                        </div>
                      </div>
                    </div>
                    <h2 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold text-white">
                      {session.last_action_payload?.player?.full_name}
                    </h2>
                    <p className="text-sm text-blue-200 mt-0.5">
                      P.No {session.last_action_payload?.player?.player_code} •{" "}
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
                          {session.last_action_payload?.is_rtm ? "Claimed via RTM" : "Purchased By"}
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

          {/* ================================================================= */}
          {/* FLOATING LIVE AUCTION CONTROLS DOCK (Organizers Only)             */}
          {/* Start/Pause | P.No | New/Next Player | SOLD | UNSOLD | RTM | Undo/Redo */}
          {/* ================================================================= */}
          {canOperate && (
            <div className="w-full max-w-[1140px] mx-auto ipl-action-dock rounded-2xl px-3 py-2 flex flex-wrap items-center justify-center gap-2">
              {/* Start / Pause / Resume */}
              {!isLive ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      "start",
                      {},
                      session.status === "PAUSED" ? "Auction resumed" : "Auction started"
                    )
                  }
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-40"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {session.status === "PAUSED" ? "Resume" : "Start"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction("pause", {}, "Auction paused")}
                  className="h-9 px-3.5 rounded-xl bg-amber-500/90 hover:bg-amber-400 text-slate-950 font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-40"
                >
                  <Pause className="w-3.5 h-3.5" />
                  Pause
                </button>
              )}

              <span className="h-6 w-px bg-blue-300/20 hidden sm:inline-block" />

              {/* P.No Quick Jump */}
              <form onSubmit={handleLoadByPno} className="inline-flex items-center gap-1">
                <div className="relative">
                  <Hash className="w-3 h-3 text-amber-300 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={pnoInput}
                    onChange={(e) => setPnoInput(e.target.value)}
                    placeholder="P.No"
                    title="Enter Player Number (e.g. 5 or CPL-005) and press Enter"
                    className="w-24 h-9 pl-7 pr-2 rounded-xl bg-[#081736]/90 border border-blue-300/35 text-xs font-mono font-bold text-white placeholder:text-blue-200/55 focus:outline-none focus:border-amber-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || !pnoInput.trim()}
                  title="Load player by P.No"
                  className="h-9 px-2.5 rounded-xl bg-[#15316e] hover:bg-blue-700 border border-blue-300/35 text-xs font-bold text-white transition disabled:opacity-35"
                >
                  Go
                </button>
              </form>

              {/* New Player / Next + Random */}
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction("next-player", {}, "Next player loaded")}
                title="Load Next / New Player onto stage"
                className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 border border-blue-300/45 text-white font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-40"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Next Player
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => runAction("next-player", { mode: "RANDOM" }, "Random player loaded")}
                title="Pick a Random New Player"
                className="h-9 px-2.5 rounded-xl bg-[#142e69] hover:bg-blue-700 border border-blue-300/35 text-blue-100 hover:text-white font-display text-xs font-bold inline-flex items-center gap-1 transition disabled:opacity-40"
              >
                <Shuffle className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden md:inline">New</span>
              </button>

              <span className="h-6 w-px bg-blue-300/20 hidden sm:inline-block" />

              {/* SOLD, UNSOLD, RTM */}
              <button
                type="button"
                disabled={busy || !currentPlayer || !highestBidder}
                onClick={openConfirmSold}
                title="Confirm SOLD to leading franchise"
                className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/45 text-white font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-35"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                SOLD
              </button>

              <button
                type="button"
                disabled={busy || !currentPlayer}
                onClick={openConfirmUnsold}
                title="Mark current player UNSOLD"
                className="h-9 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-300/45 text-white font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-35"
              >
                <XCircle className="w-3.5 h-3.5" />
                UNSOLD
              </button>

              <button
                type="button"
                disabled={busy || !currentPlayer || teams.length === 0}
                onClick={handleOpenRtmModal}
                title="Exercise Right To Match (RTM) for a franchise"
                className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 border border-amber-200/75 text-slate-950 font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-35"
              >
                <Award className="w-3.5 h-3.5" />
                RTM
              </button>

              <span className="h-6 w-px bg-blue-300/20 hidden sm:inline-block" />

              {/* Undo & Redo */}
              <button
                type="button"
                disabled={busy || !canUndoAction}
                onClick={openConfirmUndo}
                title="Undo last bid or SOLD/UNSOLD action"
                className="h-9 px-3 rounded-xl bg-[#132c63] hover:bg-blue-700 border border-blue-300/35 text-white font-display text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-35"
              >
                <Undo2 className="w-3.5 h-3.5 text-amber-300" />
                Undo
              </button>

              <button
                type="button"
                disabled={busy || !canRedoAction}
                onClick={handleRedoAction}
                title="Redo previously undone bid or SOLD/UNSOLD action"
                className="h-9 px-3 rounded-xl bg-[#132c63] hover:bg-blue-700 border border-blue-300/35 text-white font-display text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-35"
              >
                <Redo2 className="w-3.5 h-3.5 text-sky-300" />
                Redo
              </button>
            </div>
          )}
        </div>
      </main>

      {/* ===================================================================== */}
      {/* ONE SINGLE CLEAN PROFESSIONAL FOOTER                                  */}
      {/* Compact Team Boxes (Logos + Short Codes) + Right-End T / P / M        */}
      {/* ===================================================================== */}
      <footer className="relative z-20 ipl-single-footer shrink-0">
        <div className="w-full max-w-[1680px] mx-auto px-4 sm:px-8 xl:px-10 py-2 flex items-center justify-between gap-3">
          {/* Compact Slim Team Boxes (Logos + Short Abbreviations ONLY) */}
          <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto ipl-scrollbar py-0.5">
            {teams.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-blue-200/75 py-1">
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
                    title={`${t.team_name} — Points Left: ${formatCurrency(t.remaining_purse, sym)}`}
                    className={`flex items-center gap-2 px-2.5 py-1 rounded-full border shrink-0 transition-all ${
                      isLeading
                        ? "bg-blue-700/90 border-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.32)]"
                        : isSelected
                        ? "bg-blue-600/80 border-blue-200 ring-2 ring-blue-300/45"
                        : "bg-[#102554]/80 border-blue-300/25 hover:border-amber-400/50 hover:bg-[#173370]"
                    } ${canOperate ? "cursor-pointer" : "cursor-default"}`}
                  >
                    <div
                      className={`w-6 h-6 rounded-full p-0.5 flex items-center justify-center overflow-hidden shrink-0 border ${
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
                          <span className="font-display text-[9px] font-extrabold text-amber-300">
                            {t.short_name}
                          </span>
                        }
                      />
                    </div>
                    <span className="font-display text-xs font-extrabold tracking-wider text-white">
                      {t.short_name}
                    </span>
                    {isLeading && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse shrink-0"
                        title="Leading Team"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Right End of the SAME Single Footer: T (Teams), P (Players), M (Manage) */}
          <div className="shrink-0 pl-3 border-l border-blue-300/25 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "T" ? null : "T")}
              title="T — Teams & Purchased Squads"
              className={`h-8 px-3 rounded-full font-display font-extrabold text-xs tracking-wider inline-flex items-center gap-1.5 border transition-all ${
                activeDrawer === "T"
                  ? "bg-amber-400 text-slate-950 border-amber-200 shadow-md"
                  : "bg-[#132c63] hover:bg-blue-700 text-white border-blue-300/35"
              }`}
            >
              <span className={activeDrawer === "T" ? "text-slate-950 font-black" : "text-amber-300 font-black"}>
                T
              </span>
              <span className="hidden sm:inline">Teams</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "P" ? null : "P")}
              title="P — Players Pool & Category Filters"
              className={`h-8 px-3 rounded-full font-display font-extrabold text-xs tracking-wider inline-flex items-center gap-1.5 border transition-all ${
                activeDrawer === "P"
                  ? "bg-amber-400 text-slate-950 border-amber-200 shadow-md"
                  : "bg-[#132c63] hover:bg-blue-700 text-white border-blue-300/35"
              }`}
            >
              <span className={activeDrawer === "P" ? "text-slate-950 font-black" : "text-amber-300 font-black"}>
                P
              </span>
              <span className="hidden sm:inline">Players</span>
            </button>

            {canOperate && (
              <button
                type="button"
                onClick={() => setActiveDrawer(activeDrawer === "M" ? null : "M")}
                title="M — Auction Management Controls"
                className={`h-8 px-3 rounded-full font-display font-extrabold text-xs tracking-wider inline-flex items-center gap-1.5 border transition-all ${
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
        onRequestConfirmUnsold={openConfirmUnsold}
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
        onRequestConfirmUndo={openConfirmUndo}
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

      {/* ===================================================================== */}
      {/* RTM (RIGHT TO MATCH) FRANCHISE SELECTOR MODAL                         */}
      {/* ===================================================================== */}
      <AnimatePresence>
        {rtmModalOpen && currentPlayer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setRtmModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl bg-[#0d1f47] border border-amber-400/55 shadow-2xl overflow-hidden text-white"
            >
              <div className="px-5 py-4 bg-gradient-to-r from-[#132e68] to-[#0d1f47] border-b border-amber-400/30 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/60 flex items-center justify-center">
                    <Award className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-white">
                      Right To Match (RTM)
                    </h3>
                    <p className="text-xs text-blue-200">
                      {currentPlayer.full_name} ({currentPlayer.player_code}) • Match at{" "}
                      <strong className="text-amber-300">
                        {formatCurrency(rtmMatchPrice, sym)}
                      </strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRtmModalOpen(false)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto ipl-scrollbar">
                <p className="text-xs text-blue-200/85">
                  Select the franchise exercising its RTM card to acquire{" "}
                  <strong className="text-white">{currentPlayer.full_name}</strong> at{" "}
                  <strong className="text-amber-300">{formatCurrency(rtmMatchPrice, sym)}</strong>:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {teams.map((t) => {
                    const affordable =
                      t.max_bid_allowed >= rtmMatchPrice &&
                      t.players_purchased < t.max_squad_size;
                    const chosen = rtmTeamId === t.team_id;
                    return (
                      <button
                        key={t.team_id}
                        type="button"
                        disabled={!affordable}
                        onClick={() => setRtmTeamId(t.team_id)}
                        className={`p-3 rounded-xl border text-left transition flex items-center gap-3 ${
                          chosen
                            ? "bg-blue-700/85 border-amber-400 ring-2 ring-amber-400/40"
                            : affordable
                            ? "bg-[#12295c]/80 border-blue-300/25 hover:border-amber-400/50"
                            : "bg-slate-900/50 border-white/10 opacity-45 cursor-not-allowed"
                        }`}
                      >
                        <div className="w-9 h-9 rounded-full bg-[#0a193a] border border-amber-400/50 overflow-hidden flex items-center justify-center shrink-0">
                          <SafeImage
                            src={resolveMediaUrl(t.logo)}
                            alt={t.short_name}
                            className="w-full h-full object-cover rounded-full"
                            fallback={
                              <span className="font-display text-xs font-extrabold text-amber-300">
                                {t.short_name}
                              </span>
                            }
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-sm font-extrabold text-white truncate">
                            {t.short_name}
                          </div>
                          <div className="text-[11px] text-blue-200/80 truncate">{t.team_name}</div>
                          <div className="text-[11px] font-semibold text-amber-300 tabular-nums mt-0.5">
                            Purse: {formatCurrency(t.remaining_purse, sym)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="px-5 py-3.5 bg-[#0a1838] border-t border-blue-300/20 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setRtmModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!rtmTeamId || busy}
                  onClick={handleConfirmRtm}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 shadow-md transition disabled:opacity-40"
                >
                  <Award className="w-4 h-4" />
                  Confirm RTM Sale
                </button>
              </div>
            </motion.div>
          </motion.div>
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
