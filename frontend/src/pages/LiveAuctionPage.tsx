import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Trophy,
  WifiOff,
  Gavel,
  CheckCircle2,
  XCircle,
  Copy,
  Check,
  AlertCircle,
  ArrowLeft,
  Shield,
  Volume2,
  VolumeX,
  Sparkles,
  Plus,
  Minus,
  Award,
  X,
  Calendar,
  MapPin,
  Crosshair,
  Star,
  Users,
  ChevronUp,
  ChevronDown,
  Activity,
  Download,
  FileText,
  RefreshCw,
} from "lucide-react";
import stadiumBg from "../assets/stadium-arena-bg.jpg";
import {
  api,
  downloadApiFile,
  extractErrorMessage,
  formatCurrency,
  resolveMediaUrl,
} from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { useAuctionSocket } from "../hooks/useAuctionSocket";
import { Player, PlayerDisplaySettings } from "../types";
import { ConfirmModal } from "../components/ConfirmModal";
import {
  AuctionQuickDrawers,
  DEFAULT_DISPLAY_SETTINGS,
  QuickDrawerType,
} from "../components/auction/AuctionQuickDrawers";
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
  const {
    state,
    setState,
    connected,
    loading,
    error,
    remoteSelectedTeamId,
    broadcastSelectedTeam,
    refreshState,
  } = useAuctionSocket(tournamentId);

  const isAuthorizedOperator = Boolean(
    user && ["ADMIN", "ORGANIZER", "OPERATOR"].includes(user.role)
  );
  const forcedPublic =
    searchParams.get("view") === "public" ||
    (location.pathname.endsWith("/display") && !isAuthorizedOperator);

  const canOperate = isAuthorizedOperator && !forcedPublic;

  const [selectedTeamIndex, setSelectedTeamIndex] = useState<number>(0);
  const [manualStepInput, setManualStepInput] = useState<string>("");
  const [exactBidInput, setExactBidInput] = useState<string>("");
  const [downloadingPdf, setDownloadingPdf] = useState<"" | "results" | "players">("");
  const [pnoInput, setPnoInput] = useState<string>("");
  const [footerPopover, setFooterPopover] = useState<"PNO" | "POINTS" | null>(null);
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

  // Sync remote operator team highlight to viewers & other connected tabs in real time
  useEffect(() => {
    if (remoteSelectedTeamId == null || teams.length === 0) return;
    const matchedIdx = teams.findIndex((t) => t.team_id === remoteSelectedTeamId);
    if (matchedIdx !== -1) {
      setSelectedTeamIndex(matchedIdx);
    }
  }, [remoteSelectedTeamId, teams]);

  // Broadcast selected team whenever organizer changes team via keyboard/UI
  const selectTeamAndSync = useCallback(
    (idx: number) => {
      setSelectedTeamIndex(idx);
      const t = teams[idx];
      if (canOperate && t) {
        broadcastSelectedTeam(t.team_id);
      }
    },
    [canOperate, teams, broadcastSelectedTeam]
  );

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
  const parsedManualStep = Number(manualStepInput);
  const hasManualStep =
    manualStepInput.trim() !== "" && !Number.isNaN(parsedManualStep) && parsedManualStep > 0;
  const activeIncrement = hasManualStep ? Math.round(parsedManualStep) : tournamentIncrement;
  const selectedTeam = teams[selectedTeamIndex] || null;
  const isLive = session?.status === "LIVE";

  // Instant SOLD — NO confirmation popup! Strictly prevents duplicate/invalid sales.
  const handleInstantSold = useCallback(() => {
    if (!canOperate || busyRef.current || !session) return;
    if (session.status !== "LIVE") {
      showToast(
        "err",
        `Cannot mark SOLD while auction is ${session.status.replace("_", " ")}. Start or resume first.`
      );
      return;
    }
    if (!currentPlayer || currentPlayer.auction_status !== "ON_BLOCK") {
      showToast("err", "No active player on stage to sell.");
      return;
    }
    if (!highestBidder || session.current_bid <= 0) {
      showToast("err", "Place a valid bid before marking the player SOLD.");
      return;
    }
    runAction(
      "sold",
      {},
      `SOLD! ${currentPlayer.full_name} → ${highestBidder.short_name} (${formatCurrency(
        session.current_bid,
        sym
      )})`
    );
  }, [canOperate, session, currentPlayer, highestBidder, sym, runAction, showToast]);

  // Unified Bid Increment (Keyboard UP Arrow, Footer ▲, M Drawer +) — uses single tournamentIncrement
  const handleBidUpAction = useCallback(() => {
    if (!canOperate || busyRef.current || !session) return;
    if (session.status !== "LIVE") {
      showToast(
        "err",
        `Cannot bid while auction is ${session.status.replace("_", " ")}. Start or resume first.`
      );
      return;
    }
    if (!currentPlayer || currentPlayer.auction_status !== "ON_BLOCK") {
      showToast("err", "No player on stage. Click NEW PLAYER or press Enter for Next Player.");
      return;
    }

    if (!highestBidder || session.current_bid <= 0) {
      if (!selectedTeam) {
        showToast("err", "Select a team first using Left/Right arrows or short name.");
        return;
      }
      if (selectedTeam.players_purchased >= selectedTeam.max_squad_size) {
        showToast("err", `${selectedTeam.short_name} has reached maximum squad size.`);
        return;
      }
      const openingAmt = hasManualStep
        ? currentPlayer.base_price + activeIncrement
        : currentPlayer.base_price;
      if (openingAmt > selectedTeam.max_bid_allowed) {
        showToast(
          "err",
          `${selectedTeam.short_name} cannot bid ${formatCurrency(
            openingAmt,
            sym
          )} — Max allowed bid is ${formatCurrency(selectedTeam.max_bid_allowed, sym)}.`
        );
        return;
      }
      runAction(
        "bid",
        { team_id: selectedTeam.team_id, amount: openingAmt },
        `${selectedTeam.short_name} opens at ${formatCurrency(openingAmt, sym)}`
      );
      return;
    }

    const nextAmt = session.current_bid + activeIncrement;

    if (selectedTeam && selectedTeam.team_id !== highestBidder.team_id) {
      if (selectedTeam.players_purchased >= selectedTeam.max_squad_size) {
        showToast("err", `${selectedTeam.short_name} has reached maximum squad size.`);
        return;
      }
      if (nextAmt > selectedTeam.max_bid_allowed) {
        showToast(
          "err",
          `${selectedTeam.short_name} cannot bid ${formatCurrency(
            nextAmt,
            sym
          )} — Max allowed bid is ${formatCurrency(selectedTeam.max_bid_allowed, sym)}.`
        );
        return;
      }
      runAction(
        "bid",
        { team_id: selectedTeam.team_id, amount: nextAmt },
        `${selectedTeam.short_name} bid ${formatCurrency(nextAmt, sym)}`
      );
      return;
    }

    if (nextAmt > highestBidder.max_bid_allowed) {
      showToast(
        "err",
        `${highestBidder.short_name} cannot raise to ${formatCurrency(
          nextAmt,
          sym
        )} — Max allowed bid is ${formatCurrency(highestBidder.max_bid_allowed, sym)}.`
      );
      return;
    }

    runAction(
      "adjust-bid",
      { direction: "UP", step: activeIncrement },
      `Bid raised to ${formatCurrency(nextAmt, sym)}`
    );
  }, [
    canOperate,
    session,
    currentPlayer,
    highestBidder,
    selectedTeam,
    hasManualStep,
    activeIncrement,
    sym,
    runAction,
    showToast,
  ]);

  // Unified Bid Decrement (Keyboard DOWN Arrow, Footer ▼, M Drawer -)
  const handleBidDownAction = useCallback(() => {
    if (!canOperate || busyRef.current || !session) return;
    if (session.status !== "LIVE") {
      showToast(
        "err",
        `Cannot adjust bid while auction is ${session.status.replace("_", " ")}. Start or resume first.`
      );
      return;
    }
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
    const nextAmt = Math.max(currentPlayer.base_price, session.current_bid - activeIncrement);
    runAction(
      "adjust-bid",
      { direction: "DOWN", step: activeIncrement },
      `Bid lowered to ${formatCurrency(nextAmt, sym)}`
    );
  }, [canOperate, session, currentPlayer, highestBidder, activeIncrement, sym, runAction, showToast]);

  // Full Organizer Keyboard Controller
  useEffect(() => {
    if (!canOperate) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (footerPopover) {
          e.preventDefault();
          setFooterPopover(null);
          return;
        }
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
          selectTeamAndSync((selectedTeamIndex - 1 + teams.length) % teams.length);
        }
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (teams.length > 0) {
          setTeamSearchBuffer("");
          setTeamSearchMatchedName("");
          selectTeamAndSync((selectedTeamIndex + 1) % teams.length);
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
        handleInstantSold();
        return;
      }

      if (e.key === "Backspace" && teamSearchBuffer.length > 0) {
        e.preventDefault();
        const nextBuf = teamSearchBuffer.slice(0, -1);
        setTeamSearchBuffer(nextBuf);
        if (nextBuf) {
          const idx = findTeamIndexByQuery(nextBuf);
          if (idx !== -1) {
            selectTeamAndSync(idx);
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
          selectTeamAndSync(matchIdx);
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
    footerPopover,
    rtmModalOpen,
    confirmState,
    activeDrawer,
    teams,
    selectedTeamIndex,
    teamSearchBuffer,
    currentPlayer,
    highestBidder,
    selectedTeam,
    session,
    isLive,
    selectTeamAndSync,
    handleBidUpAction,
    handleBidDownAction,
    handleInstantSold,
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

  // Enforce mandatory tournament approval before accessing live auction
  if (tournament.approval_status && tournament.approval_status !== "APPROVED") {
    return (
      <div
        className="min-h-screen ipl-arena-root relative flex flex-col items-center justify-center p-6 text-center text-white"
        style={{ backgroundImage: `url(${stadiumBg})` }}
      >
        <div className="absolute inset-0 ipl-arena-overlay" />
        <div className="relative z-10 ipl-glass-panel rounded-2xl p-8 max-w-lg w-full space-y-4">
          <AlertCircle className="w-12 h-12 text-amber-300 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-white">{tournament.name}</h1>
          <p className="text-sm text-blue-100 leading-relaxed">
            Your tournament is awaiting administrator approval. Player registration and auction
            features will become available after approval.
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl ipl-gold-btn font-display text-xs font-black uppercase tracking-wider"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const tournamentLogo = resolveMediaUrl(tournament.logo);
  const playerPhoto = resolveMediaUrl(currentPlayer?.photo);

  const showSoldOverlay = session.last_action_type === "SOLD" && !currentPlayer;
  const showUnsoldOverlay = session.last_action_type === "UNSOLD" && !currentPlayer;

  const remoteSelectedTeam =
    remoteSelectedTeamId != null
      ? teams.find((t) => t.team_id === remoteSelectedTeamId) || null
      : null;
  const featuredTeam = highestBidder || (canOperate ? selectedTeam : remoteSelectedTeam);
  const bidsPlacedCount = state.current_player_bids?.length || 0;
  const lotLabel = currentPlayer
    ? (() => {
        const m = (currentPlayer.player_code || "").match(/(\d+)$/);
        return m ? `LOT ${m[1].padStart(3, "0")}` : currentPlayer.player_code || `LOT ${String(currentPlayer.id).padStart(3, "0")}`;
      })()
    : "";

  const tierInfo =
    TIER_LABEL[(currentPlayer?.category_tier || "SILVER").toUpperCase()] || TIER_LABEL.SILVER;

  const displaySettings: PlayerDisplaySettings = {
    ...DEFAULT_DISPLAY_SETTINGS,
    ...(settings.display_settings || {}),
  };

  const hasPlayerStats = Boolean(
    currentPlayer &&
      (currentPlayer.matches > 0 ||
        currentPlayer.runs > 0 ||
        currentPlayer.wickets > 0 ||
        currentPlayer.strike_rate > 0)
  );

  const targetBidAmount = (() => {
    if (!currentPlayer) return 0;
    const parsedExact = Number(exactBidInput);
    if (exactBidInput.trim() !== "" && !Number.isNaN(parsedExact) && parsedExact > 0) {
      return parsedExact;
    }
    if (!highestBidder || session.current_bid <= 0) {
      return hasManualStep ? currentPlayer.base_price + activeIncrement : currentPlayer.base_price;
    }
    return session.current_bid + activeIncrement;
  })();

  const selectedTeamCanBid = Boolean(
    isLive &&
      currentPlayer &&
      currentPlayer.auction_status === "ON_BLOCK" &&
      selectedTeam &&
      highestBidder?.team_id !== selectedTeam.team_id &&
      targetBidAmount <= selectedTeam.max_bid_allowed &&
      selectedTeam.players_purchased < selectedTeam.max_squad_size &&
      !busy
  );

  const handlePlaceBidForSelected = () => {
    if (!selectedTeam || !currentPlayer) return;
    if (!isLive) {
      showToast(
        "err",
        `Bidding disabled while auction is ${session.status.replace("_", " ")}. Start or resume first.`
      );
      return;
    }
    setExactBidInput("");
    runAction(
      "bid",
      { team_id: selectedTeam.team_id, amount: targetBidAmount },
      `${selectedTeam.short_name} bid ${formatCurrency(targetBidAmount, sym)}`
    );
  };

  // Team Click = Bid Action (respects activeIncrement entered in POINTS or saved tournament step!)
  const handleTeamClickBid = (idx: number) => {
    if (!canOperate) return;
    const clickedTeam = teams[idx];
    if (!clickedTeam) return;

    // Immediately highlight & broadcast the clicked team as the selected bidding team
    selectTeamAndSync(idx);

    // Prevent multiple bid increments from rapid double-clicks
    if (busyRef.current) return;

    // Block bidding when auction is paused, not started, or completed
    if (session.status !== "LIVE") {
      showToast(
        "err",
        `Cannot bid while auction is ${session.status.replace("_", " ")}. Start or resume the auction first.`
      );
      return;
    }

    // Block bidding when no active player is on stage (or already SOLD/UNSOLD)
    if (!currentPlayer || currentPlayer.auction_status !== "ON_BLOCK") {
      showToast("err", "No active player on stage to bid on.");
      return;
    }

    const isOpeningBid = !highestBidder || session.current_bid <= 0;
    const nextAmount = isOpeningBid
      ? hasManualStep
        ? currentPlayer.base_price + activeIncrement
        : currentPlayer.base_price
      : session.current_bid + activeIncrement;

    // Respect squad limit & max bid allowed (purse minus future squad base-price reserve)
    if (clickedTeam.players_purchased >= clickedTeam.max_squad_size) {
      showToast("err", `${clickedTeam.short_name} has reached maximum squad size.`);
      return;
    }
    if (nextAmount > clickedTeam.max_bid_allowed) {
      showToast(
        "err",
        `${clickedTeam.short_name} cannot bid ${formatCurrency(nextAmount, sym)} — Max allowed bid is ${formatCurrency(
          clickedTeam.max_bid_allowed,
          sym
        )}.`
      );
      return;
    }

    // Same action as manual bid-increment when already leading
    if (!isOpeningBid && highestBidder?.team_id === clickedTeam.team_id) {
      runAction(
        "adjust-bid",
        { direction: "UP", step: activeIncrement },
        `${clickedTeam.short_name} raised bid by ${formatCurrency(activeIncrement, sym)} to ${formatCurrency(
          nextAmount,
          sym
        )}`
      );
      return;
    }

    setExactBidInput("");
    runAction(
      "bid",
      { team_id: clickedTeam.team_id, amount: nextAmount },
      `${clickedTeam.short_name} bid ${formatCurrency(nextAmount, sym)}`
    );
  };

  const handleUpdateDisplaySettings = async (updates: Partial<PlayerDisplaySettings>) => {
    await runAction(
      "display-settings",
      { display_settings: updates },
      "Player display settings updated"
    );
  };

  const handleUpdateBidIncrement = async (amount: number) => {
    if (!amount || amount <= 0) {
      showToast("err", "Bid increment must be greater than zero.");
      return;
    }
    setManualStepInput("");
    await runAction(
      "bid-increment",
      { min_bid_increment: amount },
      `Bid increment updated to ${formatCurrency(amount, sym)}`
    );
  };

  const handleDownloadPdf = async (kind: "results" | "players") => {
    if (downloadingPdf) return;
    setDownloadingPdf(kind);
    try {
      const path =
        kind === "results"
          ? `/tournaments/${tournament.id}/report/pdf/`
          : `/tournaments/${tournament.id}/players/pdf/`;
      const safeName = (tournament.name || "tournament")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const fallback =
        kind === "results"
          ? `${safeName}-auction-results.pdf`
          : `${safeName}-registered-players.pdf`;
      await downloadApiFile(path, fallback);
      showToast(
        "ok",
        kind === "results" ? "Auction Results PDF downloaded" : "Registered Players PDF downloaded"
      );
    } catch (err: any) {
      showToast("err", extractErrorMessage(err, "Failed to download PDF."));
    } finally {
      setDownloadingPdf("");
    }
  };

  const openConfirmReauction = () => {
    if (counts.unsold_count <= 0) {
      showToast("err", "No unsold players available for re-auction.");
      return;
    }
    setConfirmState({
      open: true,
      title: "Re-Auction Unsold Players",
      message: `Move all ${counts.unsold_count} unsold player(s) back into Round ${
        session.current_round + 1
      } and bring the first unsold player onto the stage?`,
      confirmLabel: "Start Re-Auction",
      variant: "gold",
      action: async () => {
        setConfirmState(null);
        setActiveDrawer(null);
        await runAction(
          "reauction",
          { auto_load: true },
          `Round ${session.current_round + 1} re-auction started for ${counts.unsold_count} unsold player(s)`
        );
      },
    });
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
    setFooterPopover(null);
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
      {/* REGAL CHAMPIONSHIP HEADER (No Countdown Timer)                        */}
      {/* ===================================================================== */}
      <header className="relative z-20 ipl-header-clean shrink-0">
        <div className="w-full max-w-[1640px] mx-auto px-5 sm:px-8 xl:px-12 pt-3.5 pb-2 flex items-center justify-between gap-4">
          {/* Left: Tournament Emblem + Vertical Gold Divider + Uppercase Title */}
          <div className="flex items-center gap-3.5 min-w-0">
            {canOperate && (
              <Link
                to={`/dashboard/tournaments/${tournament.id}`}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white backdrop-blur-md transition shrink-0"
                title="Back to Tournament Management"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
            )}

            <div className="w-11 h-11 rounded-xl bg-gradient-to-b from-[#173678] to-[#08173b] border border-amber-400/70 p-0.5 flex items-center justify-center overflow-hidden shrink-0 shadow-[0_0_18px_rgba(245,185,42,0.3)]">
              <SafeImage
                src={tournamentLogo}
                alt={tournament.name}
                className="w-full h-full object-cover rounded-[10px]"
                fallback={
                  <span className="font-display text-sm font-black ipl-gold-text tracking-wider">
                    {tournament.name
                      .split(" ")
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase()}
                  </span>
                }
              />
            </div>

            <span className="h-9 w-px bg-gradient-to-b from-transparent via-amber-400/70 to-transparent shrink-0" />

            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl xl:text-[1.75rem] font-extrabold uppercase tracking-[0.12em] text-white truncate drop-shadow-[0_2px_12px_rgba(4,12,32,0.9)]">
                {tournament.name}
              </h1>
              <div className="text-[11px] font-semibold uppercase tracking-[0.28em] text-amber-200/90 truncate">
                {tournament.season}
                {tournament.venue || tournament.location
                  ? ` • ${tournament.venue || tournament.location}`
                  : " • LIVE AUCTION"}
              </div>
            </div>
          </div>

          {/* Right: Sleek LIVE AUCTION Pill (No Timer) + Sound Toggle + Share */}
          <div className="flex items-center gap-2 shrink-0">
            <span
              title={connected ? "Real-time sync connected" : "Reconnecting..."}
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold uppercase tracking-[0.16em] backdrop-blur-md border shadow-lg ${
                isLive
                  ? "bg-[#061333]/85 text-white border-blue-400/45"
                  : "bg-slate-900/75 text-blue-100 border-white/20"
              }`}
            >
              {connected ? (
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    isLive
                      ? "bg-rose-500 animate-pulse shadow-[0_0_10px_rgba(244,63,94,0.9)]"
                      : "bg-amber-400"
                  }`}
                />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-300" />
              )}
              {isLive ? "LIVE AUCTION" : session.status.replace("_", " ")}
            </span>

            {/* Sound On / Off Toggle */}
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? "Mute SOLD/UNSOLD sound effects" : "Enable SOLD/UNSOLD sound effects"}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md transition border ${
                soundEnabled
                  ? "bg-amber-400/20 border-amber-400/60 text-amber-200"
                  : "bg-[#07163a]/75 border-blue-300/25 text-blue-100 hover:bg-blue-900/70"
              }`}
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{soundEnabled ? "Sound On" : "Sound Off"}</span>
            </button>

            {!user && !forcedPublic && (
              <Link
                to={`/login?next=${encodeURIComponent(location.pathname)}`}
                title="Sign in as Organizer / Operator to unlock live auction controls"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/60 text-xs font-bold text-amber-200 backdrop-blur-md transition"
              >
                Operator Sign In
              </Link>
            )}

            {canOperate && (
              <button
                type="button"
                onClick={copyPublicDisplayLink}
                title="Copy public viewer link"
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#07163a]/75 hover:bg-blue-900/70 border border-blue-300/25 text-xs font-semibold text-white backdrop-blur-md transition"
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
                    ? "bg-[#102759]/92 border-amber-400/45 text-white"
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
      {/* CHAMPIONSHIP 3-PANEL LIVE AUCTION STAGE                               */}
      {/* Left & Right Luxury Cards Exact Same Size | Gold Portrait on Podium   */}
      {/* ===================================================================== */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-center overflow-y-auto lg:overflow-hidden">
        <div className="w-full max-w-[1540px] mx-auto px-4 sm:px-6 xl:px-8 py-2 flex flex-col items-center justify-center">
          <AnimatePresence mode="wait">
            {currentPlayer ? (
              <motion.div
                key={currentPlayer.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="w-full grid grid-cols-1 lg:grid-cols-[305px_305px_305px] xl:grid-cols-[340px_340px_340px] justify-center gap-5 xl:gap-7 items-center"
              >
                {/* --------------------------------------------------------- */}
                {/* RIGHT CARD — BIDDING DETAILS (Balanced Equal Size)        */}
                {/* Top 65%: Current Bid + Bidding Team | Bottom 35%: Purse   */}
                {/* --------------------------------------------------------- */}
                <section className="order-3 lg:order-3 w-full lg:h-[420px] xl:h-[455px] ipl-luxury-card rounded-2xl px-4 xl:px-5 py-3.5 xl:py-4 flex flex-col text-center">
                  {/* TOP 65% — Current Bid Ribbon + Big Gold Bid + Prominent Bidding Team */}
                  <div className="relative z-10 flex-[65] min-h-0 flex flex-col items-center justify-evenly pb-1.5">
                    {/* Top Angled Metallic Gold Ribbon */}
                    <div className="flex justify-center shrink-0">
                      <div className="ipl-gold-ribbon px-7 py-1.5 font-display text-[11px] xl:text-xs font-black uppercase tracking-[0.22em]">
                        {highestBidder
                          ? "CURRENT BID"
                          : displaySettings.show_base_price
                          ? "BASE PRICE"
                          : "OPENING BID"}
                      </div>
                    </div>

                    {/* Hero Metallic Gold Price */}
                    <motion.div
                      key={highestBidder ? session.current_bid : currentPlayer.base_price}
                      initial={{ scale: 1.07 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.22 }}
                      className="font-display text-4xl xl:text-[3.9rem] font-extrabold tracking-tight leading-none tabular-nums ipl-gold-text"
                    >
                      {highestBidder
                        ? formatCurrency(session.current_bid, sym)
                        : displaySettings.show_base_price
                        ? formatCurrency(currentPlayer.base_price, sym)
                        : "OPEN"}
                    </motion.div>

                    {/* Prominent Highlighted Bidding Team Block */}
                    <div className="w-full pt-2 border-t border-yellow-300/30 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-yellow-200/90">
                        BIDDING TEAM
                      </div>

                      {highestBidder ? (
                        <div className="flex items-center justify-center gap-3 px-1">
                          <div className="w-11 h-11 xl:w-12 xl:h-12 rounded-full bg-[#08173b] border-2 border-[#e8bc35] p-0.5 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                            <SafeImage
                              src={resolveMediaUrl(highestBidder.logo)}
                              alt={highestBidder.short_name}
                              className="w-full h-full object-cover rounded-full"
                              fallback={
                                <span className="font-display text-xs font-black text-[#f4ca44]">
                                  {highestBidder.short_name}
                                </span>
                              }
                            />
                          </div>
                          <div className="text-left min-w-0">
                            <div className="font-display text-lg xl:text-[1.45rem] font-extrabold leading-tight line-clamp-2 ipl-team-name-glow">
                              {highestBidder.team_name}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="py-1">
                          <div className="font-display text-sm xl:text-base font-bold uppercase tracking-[0.2em] text-blue-100/95">
                            NO BIDS YET
                          </div>
                          {(canOperate ? selectedTeam : remoteSelectedTeam) && (
                            <div className="text-xs text-amber-200/90 mt-0.5">
                              Selected:{" "}
                              <strong className="text-[#f4ca44]">
                                {(canOperate ? selectedTeam : remoteSelectedTeam)?.short_name}
                              </strong>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* BOTTOM 35% — Max Bid | Team Balance + Bids Placed + Bottom Gold Ribbon */}
                  <div className="relative z-10 flex-[35] min-h-0 flex flex-col justify-between pt-2 border-t border-amber-300/25">
                    {/* MAX BID | TEAM BALANCE Split */}
                    <div className="grid grid-cols-2 divide-x divide-amber-300/25">
                      <div className="px-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200/85">
                          MAX BID
                        </div>
                        <div className="font-display text-sm xl:text-base font-extrabold text-white mt-0.5 tabular-nums">
                          {featuredTeam ? formatCurrency(featuredTeam.max_bid_allowed, sym) : "—"}
                        </div>
                      </div>
                      <div className="px-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200/85">
                          TEAM BALANCE
                        </div>
                        <div className="font-display text-sm xl:text-base font-extrabold text-[#f4ca44] mt-0.5 tabular-nums">
                          {featuredTeam ? formatCurrency(featuredTeam.remaining_purse, sym) : "—"}
                        </div>
                      </div>
                    </div>

                    {/* Bids Placed Counter */}
                    <div className="flex items-center justify-center gap-1.5 text-[10px] xl:text-[11px] font-bold uppercase tracking-[0.18em] text-blue-100/90">
                      <Users className="w-3.5 h-3.5 text-[#f4ca44]" />
                      <span>{String(bidsPlacedCount).padStart(2, "0")} BIDS PLACED</span>
                    </div>

                    {/* Bottom Angled Metallic Gold Ribbon */}
                    <div className="flex justify-center shrink-0">
                      <div className="ipl-gold-ribbon-bottom w-full max-w-[250px] py-1.5 font-display text-[11px] xl:text-xs font-black uppercase tracking-[0.2em]">
                        {highestBidder
                          ? `LEADING • ${highestBidder.short_name}`
                          : "OPEN FOR BIDS"}
                      </div>
                    </div>
                  </div>
                </section>

                {/* --------------------------------------------------------- */}
                {/* CENTER — PLAYER PORTRAIT (Balanced Equal Size)            */}
                {/* --------------------------------------------------------- */}
                <section className="order-1 lg:order-2 w-full flex flex-col items-center justify-center relative">
                  {/* Subtle Stadium Vignette Behind Portrait */}
                  <div className="pointer-events-none absolute w-[300px] h-[395px] xl:w-[360px] xl:h-[470px] rounded-[40px] ipl-spotlight-halo blur-2xl" />

                  {/* Animated Shiny Metallic Gold Portrait Frame (Matched Exact Width & Height) */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                    className="relative z-10 ipl-gold-rect-frame w-[275px] h-[370px] sm:w-[295px] sm:h-[405px] lg:w-full lg:h-[420px] xl:h-[455px]"
                  >
                    <div className="ipl-gold-rect-inner w-full h-full">
                      <div className="ipl-gold-rect-glint w-full h-full rounded-[13px] overflow-hidden bg-gradient-to-b from-[#1a3f8a] via-[#102964] to-[#08163a] relative">
                        {/* Top-Left Gold LOT Plaque Only */}
                        {displaySettings.show_serial_number && (
                          <div className="absolute top-3 left-3 z-20 px-3 py-1 rounded-md ipl-gold-btn font-display text-xs font-black uppercase tracking-[0.14em]">
                            {lotLabel}
                          </div>
                        )}

                        <SafeImage
                          src={playerPhoto}
                          alt={currentPlayer.full_name}
                          className="w-full h-full object-cover object-top"
                          fallback={
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#1a408c] via-[#102964] to-[#08173c]">
                              <span className="font-display text-7xl xl:text-[5.5rem] font-extrabold tracking-tight text-blue-200/55 drop-shadow-[0_6px_22px_rgba(4,12,32,0.7)]">
                                {currentPlayer.full_name
                                  .split(" ")
                                  .map((n) => n[0])
                                  .slice(0, 2)
                                  .join("")}
                              </span>
                            </div>
                          }
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#06122e]/65 to-transparent" />
                      </div>
                    </div>
                  </motion.div>

                  {/* Tiered Metallic Gold Championship Podium Pedestal */}
                  <div className="relative z-0 -mt-1 flex flex-col items-center pointer-events-none">
                    <div className="w-[255px] xl:w-[295px] h-3 rounded-t-md ipl-gold-pedestal-tier1 border-t border-yellow-100/95" />
                    <div className="w-[290px] xl:w-[335px] h-3.5 rounded-b-lg ipl-gold-pedestal-tier2 border-t border-yellow-200/85" />
                    <div className="w-[325px] xl:w-[375px] h-2.5 rounded-full bg-yellow-300/20 blur-md -mt-0.5" />
                  </div>
                </section>

                {/* --------------------------------------------------------- */}
                {/* LEFT CARD — PLAYER DETAILS (Balanced Equal Size)          */}
                {/* --------------------------------------------------------- */}
                <section className="order-2 lg:order-1 w-full lg:h-[420px] xl:h-[455px] ipl-luxury-card rounded-2xl px-4 xl:px-5 py-3.5 xl:py-4 flex flex-col justify-between">
                  {/* Top Angled Metallic Gold Ribbon — Playing Role */}
                  <div className="relative z-10 flex justify-center shrink-0">
                    <div className="ipl-gold-ribbon px-7 py-1.5 font-display text-[11px] xl:text-xs font-black uppercase tracking-[0.22em]">
                      {displaySettings.show_role
                        ? currentPlayer.role_display || "CRICKETER"
                        : "PLAYER PROFILE"}
                    </div>
                  </div>

                  {/* Highlighted Regal Centered Player Name (Adaptive Size for Long Names, Zero Overflow) */}
                  <div className="relative z-10 text-center px-2.5 py-2.5 my-1 rounded-xl bg-[#0e265c]/75 border border-amber-300/35 shrink-0">
                    {(() => {
                      const longestWord = (currentPlayer.full_name || "")
                        .split(/\s+/)
                        .reduce((max, w) => Math.max(max, w.length), 0);
                      const nameSizeCls =
                        longestWord >= 12
                          ? "text-lg xl:text-[1.52rem] tracking-[0.03em]"
                          : longestWord >= 10
                          ? "text-xl xl:text-[1.78rem] tracking-[0.04em]"
                          : "text-2xl xl:text-[2.02rem] tracking-[0.05em]";
                      return (
                        <h2
                          className={`font-display ${nameSizeCls} font-extrabold uppercase leading-tight break-words ipl-player-name-glow`}
                        >
                          {currentPlayer.full_name}
                        </h2>
                      );
                    })()}
                  </div>

                  {/* Clean Spacious Icon-Led Rows */}
                  <div className="relative z-10 flex-1 flex flex-col justify-evenly divide-y divide-blue-300/20">
                    {displaySettings.show_age && (
                      <div className="flex items-center justify-between gap-2 py-1.5">
                        <div className="flex items-center gap-2.5 text-blue-200/90">
                          <Calendar className="w-4 h-4 text-[#f4ca44] shrink-0" />
                          <span className="text-[10.5px] font-bold uppercase tracking-[0.14em]">AGE</span>
                        </div>
                        <span className="font-display text-xs xl:text-sm font-extrabold uppercase text-[#f4ca44]">
                          {currentPlayer.age ? `${currentPlayer.age} YEARS` : "—"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_city && (
                      <div className="flex items-center justify-between gap-2 py-1.5">
                        <div className="flex items-center gap-2.5 text-blue-200/90">
                          <MapPin className="w-4 h-4 text-[#f4ca44] shrink-0" />
                          <span className="text-[10.5px] font-bold uppercase tracking-[0.14em]">
                            {displaySettings.show_overseas && currentPlayer.is_overseas
                              ? "OVERSEAS • CITY"
                              : "CITY"}
                          </span>
                        </div>
                        <span className="font-display text-xs xl:text-sm font-bold text-white truncate max-w-[165px] text-right">
                          {currentPlayer.city || "—"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_batting_style && (
                      <div className="flex items-center justify-between gap-2 py-1.5">
                        <div className="flex items-center gap-2.5 text-blue-200/90">
                          <Activity className="w-4 h-4 text-[#f4ca44] shrink-0" />
                          <span className="text-[10.5px] font-bold uppercase tracking-[0.14em]">
                            BATTING STYLE
                          </span>
                        </div>
                        <span className="font-display text-xs xl:text-sm font-bold text-white truncate max-w-[165px] text-right">
                          {currentPlayer.batting_style_display || "—"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_bowling_style && (
                      <div className="flex items-center justify-between gap-2 py-1.5">
                        <div className="flex items-center gap-2.5 text-blue-200/90">
                          <Crosshair className="w-4 h-4 text-[#f4ca44] shrink-0" />
                          <span className="text-[10.5px] font-bold uppercase tracking-[0.14em]">
                            BOWLING STYLE
                          </span>
                        </div>
                        <span className="font-display text-xs xl:text-sm font-bold text-white truncate max-w-[165px] text-right">
                          {currentPlayer.bowling_style_display || "—"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_category && (
                      <div className="flex items-center justify-between gap-2 py-1.5">
                        <div className="flex items-center gap-2.5 text-blue-200/90">
                          <Star className="w-4 h-4 text-[#f4ca44] shrink-0" />
                          <span className="text-[10.5px] font-bold uppercase tracking-[0.14em]">
                            CATEGORY
                          </span>
                        </div>
                        <span className="font-display text-xs xl:text-sm font-extrabold uppercase text-[#f4ca44] truncate max-w-[165px] text-right">
                          {currentPlayer.category_tier_display || currentPlayer.category_name || "Silver Player"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_stats && hasPlayerStats && (
                      <div className="flex items-center justify-between gap-2 py-1.5">
                        <div className="flex items-center gap-2.5 text-blue-200/90">
                          <Trophy className="w-4 h-4 text-[#f4ca44] shrink-0" />
                          <span className="text-[10.5px] font-bold uppercase tracking-[0.14em]">
                            STATS
                          </span>
                        </div>
                        <span className="font-display text-xs xl:text-sm font-bold text-white tabular-nums text-right">
                          {currentPlayer.matches}M • {currentPlayer.runs}R • {currentPlayer.wickets}W
                        </span>
                      </div>
                    )}
                  </div>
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
                    {(displaySettings.show_serial_number || displaySettings.show_role) && (
                      <p className="text-sm text-blue-200 mt-0.5">
                        {[
                          displaySettings.show_serial_number &&
                            session.last_action_payload?.player?.player_code &&
                            `P.No ${session.last_action_payload.player.player_code}`,
                          displaySettings.show_role &&
                            session.last_action_payload?.player?.role_display,
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </p>
                    )}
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
                {(displaySettings.show_serial_number ||
                  displaySettings.show_role ||
                  displaySettings.show_base_price) && (
                  <p className="relative z-10 mt-2 text-base text-blue-100">
                    {[
                      displaySettings.show_serial_number &&
                        session.last_action_payload?.player?.player_code,
                      displaySettings.show_role &&
                        session.last_action_payload?.player?.role_display,
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                    {displaySettings.show_base_price && (
                      <>
                        {(displaySettings.show_serial_number || displaySettings.show_role) && " • "}
                        Base{" "}
                        <strong className="text-amber-300">
                          {formatCurrency(session.last_action_payload?.player?.base_price, sym)}
                        </strong>
                      </>
                    )}
                  </p>
                )}
                <p className="relative z-10 mt-3 text-sm text-blue-200/80">
                  Moved to the unsold pool for re-auction.
                </p>
                {canOperate && counts.unsold_count > 0 && (
                  <div className="relative z-10 mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => runAction("next-player", {}, "Next player loaded")}
                      className="px-4 py-2 rounded-lg ipl-gold-btn font-display text-xs font-black uppercase tracking-wider disabled:opacity-40"
                    >
                      Next Player
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={openConfirmReauction}
                      className="px-4 py-2 rounded-lg bg-[#0d1f49] hover:bg-[#163270] border border-amber-400/60 text-amber-200 font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 transition disabled:opacity-40"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Re-Auction Unsold ({counts.unsold_count})
                    </button>
                  </div>
                )}
              </motion.div>
            ) : (
              /* =========================================================== */
              /* STANDBY / COMPLETED BROADCAST STAGE                         */
              /* =========================================================== */
              <motion.div
                key="standby-card"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="w-full max-w-3xl mx-auto ipl-glass-panel rounded-3xl p-7 sm:p-10 text-center"
              >
                <div className="w-18 h-18 rounded-full bg-blue-900/75 border-2 border-amber-400/70 flex items-center justify-center mx-auto mb-4 shadow-xl overflow-hidden">
                  <SafeImage
                    src={tournamentLogo}
                    alt={tournament.name}
                    className="w-full h-full object-cover rounded-full"
                    fallback={<Trophy className="w-9 h-9 text-amber-300" />}
                  />
                </div>
                <div className="text-xs font-bold uppercase tracking-[0.26em] text-amber-300">
                  {tournament.season} • Live Cricket Auction
                </div>
                <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold text-white">
                  {tournament.name}
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-blue-100/85 max-w-xl mx-auto">
                  {session.status === "COMPLETED"
                    ? "The auction has concluded. Download the complete team-wise results PDF below or re-auction any unsold players."
                    : counts.remaining_count === 0 && counts.unsold_count > 0
                    ? `All available players have been presented. ${counts.unsold_count} unsold player(s) are ready for Re-Auction.`
                    : "Ready for the next player. Click NEW PLAYER or press Enter to bring the next player onto the spotlight."}
                </p>
                <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-xl mx-auto">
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
                      Unsold
                    </div>
                    <div className="font-display text-2xl font-extrabold text-rose-300">
                      {counts.unsold_count}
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

                {/* Action Row: Re-Auction Unsold + Download Auction Results / Registered Players PDFs */}
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  {canOperate && counts.unsold_count > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={openConfirmReauction}
                      className="px-5 py-2.5 rounded-xl ipl-gold-btn font-display text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 transition disabled:opacity-40"
                    >
                      <RefreshCw className="w-4 h-4" /> Re-Auction Unsold ({counts.unsold_count})
                    </button>
                  )}

                  {(session.status === "COMPLETED" || counts.sold_count > 0) && (
                    <button
                      type="button"
                      disabled={downloadingPdf === "results"}
                      onClick={() => handleDownloadPdf("results")}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/50 text-white font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-2 transition disabled:opacity-50"
                    >
                      <Download className="w-4 h-4" />
                      {downloadingPdf === "results"
                        ? "Preparing PDF..."
                        : "Download Auction Results PDF"}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={downloadingPdf === "players"}
                    onClick={() => handleDownloadPdf("players")}
                    className="px-4 py-2.5 rounded-xl bg-[#0e2352] hover:bg-[#173575] border border-blue-300/35 text-blue-100 font-display text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-2 transition disabled:opacity-50"
                  >
                    <FileText className="w-4 h-4 text-amber-300" />
                    {downloadingPdf === "players" ? "Preparing PDF..." : "Registered Players PDF"}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* ===================================================================== */}
      {/* FLOATING MINI POPOVER ABOVE FOOTER FOR "PNO" & "POINTS" CONTROLS      */}
      {/* ===================================================================== */}
      <AnimatePresence>
        {canOperate && footerPopover && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.16 }}
            className="fixed bottom-16 left-4 sm:left-8 z-40 w-[310px] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#091a42]/96 border border-amber-400/55 shadow-[0_18px_42px_rgba(2,8,24,0.8)] backdrop-blur-xl p-4 text-white"
          >
            {footerPopover === "PNO" ? (
              <form onSubmit={handleLoadByPno} className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-extrabold uppercase tracking-[0.16em] text-amber-300">
                    Load Player By P.No
                  </span>
                  <button
                    type="button"
                    onClick={() => setFooterPopover(null)}
                    className="p-1 rounded-md hover:bg-white/10 text-blue-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    autoFocus
                    value={pnoInput}
                    onChange={(e) => setPnoInput(e.target.value)}
                    placeholder="e.g. 5 or CPL-005"
                    className="flex-1 h-9 px-3 rounded-lg bg-[#05102b] border border-blue-300/35 text-sm font-mono font-bold text-white placeholder:text-blue-200/50 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={busy || !pnoInput.trim()}
                    className="h-9 px-4 rounded-lg ipl-gold-btn font-display text-xs font-black uppercase tracking-wider disabled:opacity-40"
                  >
                    Load
                  </button>
                </div>
                <p className="text-[11px] text-blue-200/75">
                  Enter serial number or player code to bring that player directly onto the podium.
                </p>
              </form>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-extrabold uppercase tracking-[0.16em] text-amber-300">
                    Bid Points & Increment
                  </span>
                  <button
                    type="button"
                    onClick={() => setFooterPopover(null)}
                    className="p-1 rounded-md hover:bg-white/10 text-blue-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Primary: Bid Increment (+Points per team click) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold uppercase tracking-wider text-blue-200/90">
                      Increase Per Click
                    </span>
                    <span className="font-mono font-extrabold text-amber-300">
                      +{formatCurrency(activeIncrement, sym)}
                    </span>
                  </div>

                  {/* Quick Increment Presets */}
                  <div className="grid grid-cols-4 gap-1">
                    {[5000, 10000, 25000, 50000].map((preset) => {
                      const active = activeIncrement === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={busy}
                          onClick={() => handleUpdateBidIncrement(preset)}
                          className={`h-7 rounded-md font-mono text-[11px] font-bold border transition ${
                            active
                              ? "bg-amber-400 text-slate-950 border-amber-200"
                              : "bg-[#0d1f49] hover:bg-[#173373] text-blue-100 border-blue-300/30"
                          }`}
                        >
                          +{preset / 1000}K
                        </button>
                      );
                    })}
                  </div>

                  {/* Enter Custom Increase Amount — immediately active for any team click! */}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoFocus
                      value={manualStepInput}
                      onChange={(e) => setManualStepInput(e.target.value.replace(/[^\d]/g, ""))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && hasManualStep) {
                          e.preventDefault();
                          handleUpdateBidIncrement(parsedManualStep);
                        }
                      }}
                      placeholder={`Custom +points (now ${tournamentIncrement})`}
                      className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#05102b] border border-amber-400/50 text-xs font-mono font-bold text-white placeholder:text-blue-200/50 focus:outline-none focus:border-amber-300"
                    />
                    {hasManualStep && (
                      <button
                        type="button"
                        onClick={() => setManualStepInput("")}
                        title="Reset to default step"
                        className="h-9 w-8 rounded-lg bg-[#0e2352] hover:bg-blue-800 border border-blue-300/30 text-blue-200 flex items-center justify-center shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy || !hasManualStep}
                      onClick={() => handleUpdateBidIncrement(parsedManualStep)}
                      title="Save as default tournament increment"
                      className="h-9 px-3 rounded-lg ipl-gold-btn font-display text-[11px] font-black uppercase tracking-wider disabled:opacity-35 shrink-0"
                    >
                      Save
                    </button>
                  </div>

                  <p className="text-[11px] text-emerald-300/95 leading-snug">
                    {currentPlayer
                      ? `Click any team in footer to bid ${formatCurrency(
                          !highestBidder || session.current_bid <= 0
                            ? hasManualStep
                              ? currentPlayer.base_price + activeIncrement
                              : currentPlayer.base_price
                            : session.current_bid + activeIncrement,
                          sym
                        )} (+${formatCurrency(activeIncrement, sym)}).`
                      : `Active step: +${formatCurrency(activeIncrement, sym)} per click.`}
                  </p>
                </div>

                {/* Quick +/- Bid Controls */}
                <div className="flex items-center gap-1.5 pt-2 border-t border-blue-300/20">
                  <button
                    type="button"
                    disabled={busy || !highestBidder}
                    onClick={handleBidDownAction}
                    className="h-8 w-8 rounded-lg bg-[#102658] hover:bg-blue-800 border border-blue-300/35 flex items-center justify-center transition disabled:opacity-35 shrink-0"
                    title={`Decrease by ${formatCurrency(activeIncrement, sym)}`}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={
                      busy ||
                      !currentPlayer ||
                      !selectedTeam ||
                      (highestBidder?.team_id === selectedTeam.team_id ? false : !selectedTeamCanBid)
                    }
                    onClick={() => {
                      if (selectedTeam && highestBidder?.team_id === selectedTeam.team_id) {
                        handleBidUpAction();
                      } else {
                        handlePlaceBidForSelected();
                      }
                    }}
                    className="flex-1 h-8 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 border border-amber-400/55 font-display text-[11px] font-extrabold tracking-wide flex items-center justify-center gap-1.5 transition disabled:opacity-40 truncate"
                  >
                    <Gavel className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">
                      {selectedTeam
                        ? highestBidder?.team_id === selectedTeam.team_id
                          ? `Raise ${selectedTeam.short_name} (+${formatCurrency(activeIncrement, sym)})`
                          : `Bid ${selectedTeam.short_name} • ${formatCurrency(targetBidAmount, sym)}`
                        : "Select Team"}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={busy || !currentPlayer}
                    onClick={handleBidUpAction}
                    className="h-8 w-8 rounded-lg bg-[#102658] hover:bg-blue-800 border border-amber-400/55 text-amber-300 flex items-center justify-center transition disabled:opacity-35 shrink-0"
                    title={`Increase by ${formatCurrency(activeIncrement, sym)}`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Secondary: Optional Direct Exact Total Bid */}
                <div className="pt-2 border-t border-blue-300/20 space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-blue-200/75">
                    Or Jump To Exact Total Bid ({selectedTeam?.short_name || "Select Team"})
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={exactBidInput}
                      onChange={(e) => setExactBidInput(e.target.value.replace(/[^\d]/g, ""))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && selectedTeamCanBid) {
                          e.preventDefault();
                          handlePlaceBidForSelected();
                          setFooterPopover(null);
                        }
                      }}
                      placeholder="Exact total amount..."
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#05102b] border border-blue-300/30 text-xs font-mono font-bold text-white placeholder:text-blue-200/45 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      disabled={!selectedTeamCanBid || exactBidInput.trim() === ""}
                      onClick={() => {
                        handlePlaceBidForSelected();
                        setFooterPopover(null);
                      }}
                      className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-display text-[11px] font-extrabold uppercase tracking-wider disabled:opacity-35 shrink-0"
                    >
                      Set
                    </button>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===================================================================== */}
      {/* ONE SINGLE UNIFIED CHAMPIONSHIP BOTTOM COMMAND BAR                    */}
      {/* [▲/▼] [PNO] [NEW PLAYER] [POINTS] | [TEAMS] | [SOLD][UNSOLD][RTM][START][UNDO][REDO] | [T][P][M][F] */}
      {/* ===================================================================== */}
      <footer className="relative z-20 ipl-single-footer shrink-0">
        <div className="w-full max-w-[1680px] mx-auto px-2.5 sm:px-4 xl:px-6 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
          {/* SEGMENT 1 (Organizer Only): ▲/▼ Bid Arrows + PNO + NEW PLAYER (Gold) + POINTS */}
          {canOperate && (
            <div className="flex items-center gap-1 xl:gap-1.5 shrink-0 pr-2 border-r border-blue-300/20">
              {/* Compact Stacked Bid Up / Down Arrows */}
              <div className="flex flex-col gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={busy || !currentPlayer}
                  onClick={handleBidUpAction}
                  title={`Raise Bid +${formatCurrency(tournamentIncrement, sym)} (↑)`}
                  className="w-6 h-[16px] rounded bg-[#102554] hover:bg-blue-700 border border-amber-400/50 text-amber-300 flex items-center justify-center transition disabled:opacity-35"
                >
                  <ChevronUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={busy || !highestBidder}
                  onClick={handleBidDownAction}
                  title={`Lower Bid -${formatCurrency(tournamentIncrement, sym)} (↓)`}
                  className="w-6 h-[16px] rounded bg-[#102554] hover:bg-blue-700 border border-blue-300/35 text-blue-200 flex items-center justify-center transition disabled:opacity-35"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setFooterPopover(footerPopover === "PNO" ? null : "PNO")}
                title="Jump to player by Player Number (P.No)"
                className={`h-8 xl:h-9 px-2 xl:px-3 rounded-md font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider border transition shrink-0 ${
                  footerPopover === "PNO"
                    ? "bg-blue-600 text-white border-amber-400"
                    : "bg-[#0d1f49] hover:bg-[#16316e] text-blue-100 border-blue-300/30"
                }`}
              >
                PNO
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => runAction("next-player", {}, "Next player loaded")}
                title="Bring New / Next Player onto the podium"
                className="h-8 xl:h-9 px-2.5 xl:px-3.5 rounded-md ipl-gold-btn font-display text-[10px] xl:text-[11px] font-black uppercase tracking-wider transition shrink-0 disabled:opacity-40 whitespace-nowrap"
              >
                NEW PLAYER
              </button>

              <button
                type="button"
                onClick={() => setFooterPopover(footerPopover === "POINTS" ? null : "POINTS")}
                title={`Bid Points / Increase Amount (+${formatCurrency(activeIncrement, sym)} per click)`}
                className={`h-8 xl:h-9 px-2 xl:px-3 rounded-md font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider border transition shrink-0 whitespace-nowrap ${
                  footerPopover === "POINTS" || hasManualStep
                    ? "bg-blue-600 text-white border-[#f4ca44]"
                    : "bg-[#0d1f49] hover:bg-[#16316e] text-blue-100 border-blue-300/30"
                }`}
              >
                {hasManualStep
                  ? `POINTS +${
                      activeIncrement >= 1000 && activeIncrement % 1000 === 0
                        ? `${activeIncrement / 1000}K`
                        : activeIncrement
                    }`
                  : "POINTS"}
              </button>
            </div>
          )}
          {!canOperate && !user && !forcedPublic && (
            <div className="flex items-center shrink-0 pr-2 border-r border-blue-300/20">
              <Link
                to={`/login?next=${encodeURIComponent(location.pathname)}`}
                title="Sign in as organizer/operator to unlock PNO, NEW PLAYER, POINTS, SOLD, UNSOLD, RTM, UNDO/REDO & Manage controls"
                className="h-7 xl:h-8 px-2.5 xl:px-3 rounded-md bg-amber-400/15 hover:bg-amber-400/25 border border-[#f4ca44]/60 text-[#f4ca44] font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <Gavel className="w-3 h-3" /> Unlock Operator Keys
              </Link>
            </div>
          )}

          {/* SEGMENT 2 (Everyone): Compact Team Shortcut Codes Only (Exact Reference Pic Style) */}
          <div className="flex-1 min-w-[100px] flex items-center justify-start lg:justify-center gap-1 overflow-x-auto ipl-scrollbar py-0.5">
            {teams.length === 0 ? (
              <div className="flex items-center gap-1.5 text-xs text-blue-200/75 px-2">
                <Shield className="w-3.5 h-3.5 text-amber-300" /> No approved teams yet
              </div>
            ) : (
              teams.map((t, idx) => {
                const isLeading = highestBidder?.team_id === t.team_id;
                const isSelected =
                  (canOperate && selectedTeamIndex === idx) ||
                  (!canOperate && remoteSelectedTeamId === t.team_id);

                return (
                  <button
                    key={t.team_id}
                    ref={(el) => {
                      teamButtonRefs.current[idx] = el;
                    }}
                    type="button"
                    disabled={canOperate && busy}
                    onClick={() => {
                      if (canOperate) handleTeamClickBid(idx);
                    }}
                    title={
                      canOperate
                        ? `Click to bid +${formatCurrency(activeIncrement, sym)} for ${
                            t.team_name
                          } • Balance: ${formatCurrency(
                            t.remaining_purse,
                            sym
                          )} • Max Bid: ${formatCurrency(t.max_bid_allowed, sym)}`
                        : `${t.team_name} — Balance: ${formatCurrency(t.remaining_purse, sym)}`
                    }
                    className={`h-7 xl:h-8 min-w-[36px] px-2 xl:px-2.5 rounded border flex items-center justify-center shrink-0 transition-all ${
                      isLeading
                        ? "bg-blue-600 border-[#f4ca44] text-white ring-1 ring-[#f4ca44]/70"
                        : isSelected
                        ? "bg-blue-800/90 border-sky-300 text-white"
                        : "bg-[#0d1f49]/95 border-blue-300/25 text-blue-100 hover:border-[#f4ca44] hover:bg-[#152f69] hover:text-white"
                    } ${canOperate ? "cursor-pointer active:scale-95 disabled:opacity-60" : "cursor-default"}`}
                  >
                    <span className="font-display text-[11px] font-extrabold tracking-wider">
                      {t.short_name}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* SEGMENT 3 (Organizer Only): SOLD | UNSOLD | RTM | START/PAUSE | UNDO | REDO */}
          {canOperate && (
            <div className="flex items-center gap-1 xl:gap-1.5 shrink-0 pl-2 border-l border-blue-300/20">
              <button
                type="button"
                disabled={busy || !isLive || !currentPlayer || !highestBidder}
                onClick={handleInstantSold}
                title="Mark player SOLD immediately to leading franchise"
                className="h-8 xl:h-9 px-2.5 xl:px-3 rounded-md bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/50 text-white font-display text-[10px] xl:text-[11px] font-black uppercase tracking-wider transition disabled:opacity-35"
              >
                SOLD
              </button>

              <button
                type="button"
                disabled={busy || !currentPlayer}
                onClick={openConfirmUnsold}
                title="Mark current player UNSOLD"
                className="h-8 xl:h-9 px-2.5 xl:px-3 rounded-md bg-rose-600 hover:bg-rose-500 border border-rose-300/50 text-white font-display text-[10px] xl:text-[11px] font-black uppercase tracking-wider transition disabled:opacity-35"
              >
                UNSOLD
              </button>

              <button
                type="button"
                disabled={busy || !currentPlayer || teams.length === 0}
                onClick={handleOpenRtmModal}
                title="Exercise Right To Match (RTM)"
                className="h-8 xl:h-9 px-2 xl:px-2.5 rounded-md bg-[#0f2454] hover:bg-blue-700 border border-amber-400/55 text-amber-200 font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider transition disabled:opacity-35"
              >
                RTM
              </button>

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
                  title={session.status === "PAUSED" ? "Resume Live Auction" : "Start Live Auction"}
                  className="h-8 xl:h-9 px-2.5 xl:px-3 rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-300/50 text-white font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider transition disabled:opacity-40"
                >
                  {session.status === "PAUSED" ? "RESUME" : "START"}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction("pause", {}, "Auction paused")}
                  title="Pause Live Auction"
                  className="h-8 xl:h-9 px-2.5 xl:px-3 rounded-md bg-[#0f2454] hover:bg-amber-500/25 border border-amber-400/45 text-amber-200 font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider transition disabled:opacity-40"
                >
                  PAUSE
                </button>
              )}

              <button
                type="button"
                disabled={busy || !canUndoAction}
                onClick={openConfirmUndo}
                title="Undo last bid or SOLD/UNSOLD"
                className="h-8 xl:h-9 px-2 xl:px-2.5 rounded-md bg-[#0d1f49] hover:bg-[#16316e] border border-blue-300/30 text-blue-100 font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider transition disabled:opacity-35"
              >
                UNDO
              </button>

              <button
                type="button"
                disabled={busy || !canRedoAction}
                onClick={handleRedoAction}
                title="Redo previously undone action"
                className="h-8 xl:h-9 px-2 xl:px-2.5 rounded-md bg-[#0d1f49] hover:bg-[#16316e] border border-blue-300/30 text-blue-100 font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider transition disabled:opacity-35"
              >
                REDO
              </button>
            </div>
          )}

          {/* SEGMENT 4 (Right End of SAME Single Footer): Compact Square Letter Keys T | P | M | F */}
          <div className="shrink-0 pl-2 border-l border-blue-300/20 flex items-center gap-1 xl:gap-1.5">
            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "T" ? null : "T")}
              title="T — Teams & Purchased Squads"
              className={`w-8 h-8 xl:w-9 xl:h-9 rounded-md font-display font-black text-xs border transition flex items-center justify-center ${
                activeDrawer === "T"
                  ? "ipl-gold-btn"
                  : "bg-[#0d1f49] hover:bg-blue-700 text-white border-blue-300/30"
              }`}
            >
              T
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "P" ? null : "P")}
              title="P — Players Pool & Category Filters"
              className={`w-8 h-8 xl:w-9 xl:h-9 rounded-md font-display font-black text-xs border transition flex items-center justify-center ${
                activeDrawer === "P"
                  ? "ipl-gold-btn"
                  : "bg-[#0d1f49] hover:bg-blue-700 text-white border-blue-300/30"
              }`}
            >
              P
            </button>

            {canOperate && (
              <button
                type="button"
                onClick={() => setActiveDrawer(activeDrawer === "M" ? null : "M")}
                title="M — Auction Management Panel"
                className={`w-8 h-8 xl:w-9 xl:h-9 rounded-md font-display font-black text-xs border transition flex items-center justify-center ${
                  activeDrawer === "M"
                    ? "ipl-gold-btn"
                    : "bg-blue-700 hover:bg-blue-600 text-amber-200 border-amber-400/55"
                }`}
              >
                M
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              title={isFullscreen ? "F — Exit Fullscreen" : "F — Toggle Fullscreen"}
              className={`w-8 h-8 xl:w-9 xl:h-9 rounded-md font-display font-black text-xs border transition flex items-center justify-center ${
                isFullscreen
                  ? "ipl-gold-btn"
                  : "bg-[#0d1f49] hover:bg-blue-700 text-blue-100 border-blue-300/30"
              }`}
            >
              F
            </button>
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
        onSelectTeamIndex={selectTeamAndSync}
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
        onRequestConfirmSold={handleInstantSold}
        onRequestConfirmUnsold={openConfirmUnsold}
        onRequestConfirmReauction={openConfirmReauction}
        onRequestConfirmUndo={openConfirmUndo}
        onUpdateDisplaySettings={handleUpdateDisplaySettings}
        onUpdateBidIncrement={handleUpdateBidIncrement}
        onDownloadPdf={handleDownloadPdf}
        downloadingPdf={downloadingPdf}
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
