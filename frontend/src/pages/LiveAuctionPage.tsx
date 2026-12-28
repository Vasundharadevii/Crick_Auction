import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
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
  RotateCcw,
  Play,
  Search,
} from "lucide-react";
import stadiumBg from "../assets/stadium-arena-bg.jpg";
import {
  api,
  CRICKET_PLAYER_FALLBACK,
  CRICKET_TEAM_FALLBACK,
  downloadApiFile,
  extractErrorMessage,
  formatCurrency,
  formatPlayerSerial,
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
import { CelebrationBurst } from "../components/broadcast/CelebrationBurst";
import { TopTeamLogoBar, BottomSoldPlayerTicker } from "../components/broadcast/BroadcastTickers";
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
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const {
    state,
    setState,
    connected,
    loading,
    error,
    remoteSelectedTeamId,
    clearRemoteSelectedTeam,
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

  const [selectedTeamIndex, setSelectedTeamIndex] = useState<number | null>(null);
  const [manualStepInput, setManualStepInput] = useState<string>("");
  const [exactBidInput, setExactBidInput] = useState<string>("");
  const [downloadingPdf, setDownloadingPdf] = useState<"" | "results" | "players" | "teams">("");
  const [pnoInput, setPnoInput] = useState<string>("");
  const [pnoFocused, setPnoFocused] = useState<boolean>(false);
  const pnoInputRef = useRef<HTMLInputElement | null>(null);
  const stageMainRef = useRef<HTMLElement | null>(null);
  const [rtmModalOpen, setRtmModalOpen] = useState<boolean>(false);
  const [rtmTeamId, setRtmTeamId] = useState<number | null>(null);
  const [busy, setBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<QuickDrawerType>(null);
  const [drawerInitialTeamId, setDrawerInitialTeamId] = useState<number | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [soldBurstKey, setSoldBurstKey] = useState<number>(0);
  const lastCelebratedSoldRef = useRef<string>("");
  const demoRedirectedRef = useRef<boolean>(false);

  // Audio control (respects browser autoplay rules; off until enabled by user interaction)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const lastPlayedEventRef = useRef<string>("");

  // Keyboard team keyword instant-bid state (dynamic prefix matching)
  const [teamSearchBuffer, setTeamSearchBuffer] = useState<string>("");
  const [teamSearchMatchIndices, setTeamSearchMatchIndices] = useState<number[]>([]);
  const teamSearchBufferRef = useRef<string>("");
  const lastAutoBidRef = useRef<{ teamIdx: number; query: string; ts: number } | null>(null);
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

  // Auto-redirect logged-in users from shared public demo template to their own isolated personal demo
  useEffect(() => {
    if (
      !user ||
      !state?.tournament?.is_demo ||
      state.tournament.slug !== "cricbid-premier-league-2026-demo" ||
      demoRedirectedRef.current
    ) {
      return;
    }
    demoRedirectedRef.current = true;
    api
      .get<{ id: number }>("/auction/my-demo/")
      .then((res) => {
        if (res.data?.id && String(res.data.id) !== String(tournamentId)) {
          const nextPath = location.pathname.endsWith("/display")
            ? `/auction/${res.data.id}/display${location.search}`
            : `/auction/${res.data.id}${location.search}`;
          navigate(nextPath, { replace: true });
        }
      })
      .catch(() => {
        demoRedirectedRef.current = false;
      });
  }, [user, state?.tournament?.is_demo, state?.tournament?.slug, tournamentId, location.pathname, location.search, navigate]);

  // Play short broadcast sound & trigger SOLD confetti celebration ONCE per new SOLD event
  useEffect(() => {
    const actionType = state?.session.last_action_type;
    const stamp = state?.session.last_action_payload?.timestamp || state?.session.updated_at || "";
    if (!actionType || !stamp) return;
    const eventKey = `${actionType}:${stamp}`;
    if (lastPlayedEventRef.current === "") {
      // Seed initial state without firing sound or confetti unexpectedly on initial page load
      lastPlayedEventRef.current = eventKey;
      if (actionType === "SOLD") {
        lastCelebratedSoldRef.current = eventKey;
      }
      return;
    }
    if (lastPlayedEventRef.current === eventKey) return;
    lastPlayedEventRef.current = eventKey;

    if (actionType === "SOLD" && !state?.current_player && lastCelebratedSoldRef.current !== eventKey) {
      lastCelebratedSoldRef.current = eventKey;
      setSoldBurstKey((k) => k + 1);
    }

    if (!soundEnabled) return;
    if (actionType === "SOLD") {
      playSoldSound();
    } else if (actionType === "UNSOLD") {
      playUnsoldSound();
    }
  }, [
    state?.session.last_action_type,
    state?.session.last_action_payload?.timestamp,
    state?.session.updated_at,
    state?.current_player,
    soundEnabled,
  ]);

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
  const currentPlayerId = state?.current_player?.id ?? null;
  const lastTrackedPlayerIdRef = useRef<number | null | undefined>(undefined);

  useEffect(() => {
    if (selectedTeamIndex !== null && (teams.length === 0 || selectedTeamIndex >= teams.length)) {
      setSelectedTeamIndex(null);
    }
  }, [teams.length, selectedTeamIndex]);

  // Reset team selection and per-player custom bid points whenever a new player loads or clears
  const resetPerPlayerControls = useCallback(() => {
    setSelectedTeamIndex(null);
    clearRemoteSelectedTeam();
    if (canOperate) {
      broadcastSelectedTeam(null);
    }
    setManualStepInput("");
    setExactBidInput("");
    teamSearchBufferRef.current = "";
    lastAutoBidRef.current = null;
    setTeamSearchBuffer("");
    setTeamSearchMatchIndices([]);
  }, [canOperate, clearRemoteSelectedTeam, broadcastSelectedTeam]);

  useEffect(() => {
    if (lastTrackedPlayerIdRef.current === undefined) {
      lastTrackedPlayerIdRef.current = currentPlayerId;
      return;
    }
    if (lastTrackedPlayerIdRef.current !== currentPlayerId) {
      lastTrackedPlayerIdRef.current = currentPlayerId;
      resetPerPlayerControls();
    }
  }, [currentPlayerId, resetPerPlayerControls]);

  // Sync remote operator team highlight to viewers & other connected tabs in real time
  useEffect(() => {
    if (remoteSelectedTeamId == null) {
      if (!canOperate) setSelectedTeamIndex(null);
      return;
    }
    if (teams.length === 0) return;
    const matchedIdx = teams.findIndex((t) => t.team_id === remoteSelectedTeamId);
    if (matchedIdx !== -1) {
      setSelectedTeamIndex(matchedIdx);
    }
  }, [remoteSelectedTeamId, teams, canOperate]);

  // Broadcast selected team whenever organizer changes team via keyboard/UI
  const selectTeamAndSync = useCallback(
    (idx: number | null) => {
      setSelectedTeamIndex(idx);
      const t = idx !== null ? teams[idx] : null;
      if (canOperate) {
        broadcastSelectedTeam(t ? t.team_id : null);
      }
    },
    [canOperate, teams, broadcastSelectedTeam]
  );

  useEffect(() => {
    if (selectedTeamIndex === null) return;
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
        if (["next-player", "select-player", "reauction", "skip", "sold", "unsold"].includes(endpoint)) {
          resetPerPlayerControls();
        }
        if (endpoint === "sold" || endpoint === "rtm") {
          const soldStamp =
            res.data?.session?.last_action_payload?.timestamp ||
            res.data?.session?.updated_at ||
            String(Date.now());
          const soldKey = `SOLD:${soldStamp}`;
          if (lastCelebratedSoldRef.current !== soldKey) {
            lastCelebratedSoldRef.current = soldKey;
            setSoldBurstKey((k) => k + 1);
          }
        }
        setState(res.data);
        if (okMsg) showToast("ok", okMsg);
      } catch (err: any) {
        showToast("err", extractErrorMessage(err, "Action failed."));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [tournamentId, setState, showToast, resetPerPlayerControls]
  );

  // Dynamic prefix matching against live team short_name & team_name (case-insensitive)
  const findMatchingTeamIndices = useCallback(
    (rawQuery: string): number[] => {
      const q = rawQuery.trim().toUpperCase();
      if (!q || teams.length === 0) return [];
      const matches: number[] = [];
      teams.forEach((t, idx) => {
        const shortUp = (t.short_name || "").trim().toUpperCase();
        const nameUp = (t.team_name || "").trim().toUpperCase();
        if (shortUp.startsWith(q) || nameUp.startsWith(q)) {
          matches.push(idx);
        }
      });
      return matches;
    },
    [teams]
  );

  const clearTeamKeywordState = useCallback(() => {
    if (searchClearTimerRef.current) {
      window.clearTimeout(searchClearTimerRef.current);
      searchClearTimerRef.current = null;
    }
    teamSearchBufferRef.current = "";
    setTeamSearchBuffer("");
    setTeamSearchMatchIndices([]);
  }, []);

  const resetSearchBufferSoon = useCallback(() => {
    if (searchClearTimerRef.current) window.clearTimeout(searchClearTimerRef.current);
    searchClearTimerRef.current = window.setTimeout(() => {
      teamSearchBufferRef.current = "";
      setTeamSearchBuffer("");
      setTeamSearchMatchIndices([]);
    }, 2500);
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
  const selectedTeam = selectedTeamIndex !== null ? teams[selectedTeamIndex] || null : null;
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
      setManualStepInput("");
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
      setManualStepInput("");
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

    setManualStepInput("");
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

  // Unified Team Bid Action — used by BOTH clicking a team button AND immediate team keyword bidding!
  const handleTeamClickBid = useCallback(
    (idx: number) => {
      if (!canOperate || !session) return;
      const clickedTeam = teams[idx];
      if (!clickedTeam) return;

      // Immediately highlight & broadcast the chosen team
      selectTeamAndSync(idx);

      // Prevent overlapping requests from rapid double-clicks / keystrokes
      if (busyRef.current) return;

      if (session.status !== "LIVE") {
        showToast(
          "err",
          `Cannot bid while auction is ${session.status.replace("_", " ")}. Start the auction first.`
        );
        return;
      }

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

      // If this team is already leading, raise their bid by activeIncrement and reset custom PTS
      if (!isOpeningBid && highestBidder?.team_id === clickedTeam.team_id) {
        setManualStepInput("");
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
      setManualStepInput("");
      runAction(
        "bid",
        { team_id: clickedTeam.team_id, amount: nextAmount },
        `${clickedTeam.short_name} bid ${formatCurrency(nextAmount, sym)}`
      );
    },
    [
      canOperate,
      session,
      teams,
      selectTeamAndSync,
      currentPlayer,
      highestBidder,
      hasManualStep,
      activeIncrement,
      sym,
      runAction,
      showToast,
    ]
  );

  // Full Organizer Keyboard Controller
  useEffect(() => {
    if (!canOperate) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (pnoFocused) {
          e.preventDefault();
          setPnoFocused(false);
          pnoInputRef.current?.blur();
          stageMainRef.current?.focus({ preventScroll: true });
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
        if (teamSearchBufferRef.current) {
          e.preventDefault();
          clearTeamKeywordState();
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
      const isPointsInput =
        tag === "input" && target?.getAttribute("aria-label") === "Points";
      const isAlphaTeamKey = e.key.length === 1 && /^[a-zA-Z]$/.test(e.key);

      if (
        (tag === "input" && !(isPointsInput && isAlphaTeamKey)) ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable ||
        Boolean(activeDrawer)
      ) {
        return;
      }

      if (isPointsInput && isAlphaTeamKey) {
        (target as HTMLInputElement).blur();
        stageMainRef.current?.focus({ preventScroll: true });
      }

      if (e.ctrlKey || e.altKey || e.metaKey) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (teams.length > 0) {
          clearTeamKeywordState();
          const nextIdx =
            selectedTeamIndex === null
              ? teams.length - 1
              : (selectedTeamIndex - 1 + teams.length) % teams.length;
          selectTeamAndSync(nextIdx);
        }
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (teams.length > 0) {
          clearTeamKeywordState();
          const nextIdx =
            selectedTeamIndex === null ? 0 : (selectedTeamIndex + 1) % teams.length;
          selectTeamAndSync(nextIdx);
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

      // STRICT: Pressing Enter ONLY confirms/raises the bid (or loads next player when stage is empty).
      // Pressing Enter MUST NEVER automatically mark a player as SOLD.
      if (e.key === "Enter") {
        e.preventDefault();
        if (busyRef.current) return;
        if (!currentPlayer) {
          if (isLive) runAction("next-player", {}, "Next player loaded");
          return;
        }
        handleBidUpAction();
        return;
      }

      if (e.key === "Backspace" && teamSearchBufferRef.current.length > 0) {
        e.preventDefault();
        const nextBuf = teamSearchBufferRef.current.slice(0, -1);
        teamSearchBufferRef.current = nextBuf;
        setTeamSearchBuffer(nextBuf);
        if (nextBuf) {
          const matches = findMatchingTeamIndices(nextBuf);
          setTeamSearchMatchIndices(matches);
          resetSearchBufferSoon();
        } else {
          clearTeamKeywordState();
        }
        return;
      }

      // Immediate Dynamic Team Keyword Bidding (case-insensitive prefix matching, NO Enter required!)
      if (e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key) && teams.length > 0) {
        e.preventDefault();
        const nextChar = e.key.toUpperCase();
        const currentBuf = teamSearchBufferRef.current;

        // If the user typed a rapid 2nd letter right after a unique 1-letter auto-bid (e.g. "RB" after "R" bid RBS),
        // absorb the continuation letter cleanly without double-bidding or showing an error.
        if (!currentBuf && lastAutoBidRef.current) {
          const elapsed = Date.now() - lastAutoBidRef.current.ts;
          const prevTeam = teams[lastAutoBidRef.current.teamIdx];
          const continued = lastAutoBidRef.current.query + nextChar;
          if (
            elapsed < 450 &&
            prevTeam &&
            (prevTeam.short_name.toUpperCase().startsWith(continued) ||
              prevTeam.team_name.toUpperCase().startsWith(continued))
          ) {
            lastAutoBidRef.current = {
              teamIdx: lastAutoBidRef.current.teamIdx,
              query: continued,
              ts: Date.now(),
            };
            return;
          }
          lastAutoBidRef.current = null;
        }

        const combined = (currentBuf + nextChar).slice(0, 12);
        let matches = findMatchingTeamIndices(combined);
        let effectiveQuery = combined;

        // If extending an ambiguous prefix yields 0 matches, retry with just the new keystroke
        if (matches.length === 0 && currentBuf.length > 0) {
          const singleMatches = findMatchingTeamIndices(nextChar);
          if (singleMatches.length > 0) {
            matches = singleMatches;
            effectiveQuery = nextChar;
          }
        }

        if (matches.length === 1) {
          // UNIQUE TEAM IDENTIFIED — trigger that team's bid IMMEDIATELY (no Enter needed!)
          const targetIdx = matches[0];
          clearTeamKeywordState();
          lastAutoBidRef.current = {
            teamIdx: targetIdx,
            query: effectiveQuery,
            ts: Date.now(),
          };
          handleTeamClickBid(targetIdx);
        } else if (matches.length > 1) {
          // MULTIPLE TEAMS MATCH — do NOT bid yet; show matching teams & wait for next letter!
          teamSearchBufferRef.current = effectiveQuery;
          setTeamSearchBuffer(effectiveQuery);
          setTeamSearchMatchIndices(matches);
          resetSearchBufferSoon();
        } else {
          // No team matches this keyword
          teamSearchBufferRef.current = effectiveQuery;
          setTeamSearchBuffer(effectiveQuery);
          setTeamSearchMatchIndices([]);
          resetSearchBufferSoon();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    canOperate,
    pnoFocused,
    rtmModalOpen,
    confirmState,
    activeDrawer,
    teams,
    selectedTeamIndex,
    currentPlayer,
    isLive,
    selectTeamAndSync,
    handleBidUpAction,
    handleBidDownAction,
    handleTeamClickBid,
    runAction,
    findMatchingTeamIndices,
    clearTeamKeywordState,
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
  const featuredTeam = (canOperate ? selectedTeam : remoteSelectedTeam) || highestBidder;
  const bidsPlacedCount = state.current_player_bids?.length || 0;
  const lotLabel = currentPlayer
    ? formatPlayerSerial(currentPlayer.player_code, currentPlayer.id)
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
        `Bidding disabled while auction is ${session.status.replace("_", " ")}. Start first.`
      );
      return;
    }
    setExactBidInput("");
    setManualStepInput("");
    runAction(
      "bid",
      { team_id: selectedTeam.team_id, amount: targetBidAmount },
      `${selectedTeam.short_name} bid ${formatCurrency(targetBidAmount, sym)}`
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

  const handleDownloadPdf = async (kind: "results" | "players" | "teams") => {
    if (downloadingPdf) return;
    setDownloadingPdf(kind);
    try {
      const path =
        kind === "results"
          ? `/tournaments/${tournament.id}/report/pdf/`
          : kind === "teams"
          ? `/tournaments/${tournament.id}/teams/pdf/`
          : `/tournaments/${tournament.id}/players/pdf/`;
      const safeName = (tournament.name || "tournament")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      const fallback =
        kind === "results"
          ? `${safeName}-auction-results.pdf`
          : kind === "teams"
          ? `${safeName}-all-teams.pdf`
          : `${safeName}-registered-players.pdf`;
      await downloadApiFile(path, fallback);
      showToast(
        "ok",
        kind === "results"
          ? "Auction Results PDF downloaded"
          : kind === "teams"
          ? "All Teams PDF downloaded"
          : "Registered Players PDF downloaded"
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

  const matchedPnoPlayers = (() => {
    const raw = pnoInput.trim();
    if (!raw) return [] as Player[];
    const lower = raw.toLowerCase();
    const numeric = /^\d+$/.test(raw) ? parseInt(raw, 10) : null;
    const approved = players.filter((p) => p.registration_status === "APPROVED");

    const scored = approved
      .map((p) => {
        const serial = formatPlayerSerial(p.player_code, p.id);
        const serialLower = serial.toLowerCase();
        const rawCodeLower = (p.player_code || "").toLowerCase();
        const nameLower = (p.full_name || "").toLowerCase();

        let score = 0;
        if (serialLower === lower || rawCodeLower === lower) {
          score = 100;
        } else if (numeric !== null) {
          const serialNum = parseInt(serial, 10);
          if (!Number.isNaN(serialNum) && serialNum === numeric) {
            score = 95;
          } else if (serialLower.includes(lower) || p.auction_order === numeric || p.id === numeric) {
            score = 80;
          }
        }
        if (score === 0) {
          if (nameLower === lower) score = 90;
          else if (nameLower.startsWith(lower)) score = 75;
          else if (nameLower.includes(lower)) score = 60;
          else if (serialLower.includes(lower) || rawCodeLower.includes(lower)) score = 55;
        }
        return { player: p, score };
      })
      .filter((item) => item.score > 0);

    scored.sort((a, b) => {
      const aSold = a.player.auction_status === "SOLD" ? 1 : 0;
      const bSold = b.player.auction_status === "SOLD" ? 1 : 0;
      if (b.score !== a.score) return b.score - a.score;
      if (aSold !== bSold) return aSold - bSold;
      return a.player.id - b.player.id;
    });

    return scored.slice(0, 6).map((s) => s.player);
  })();

  const handleSelectSearchedPlayer = (matched: Player) => {
    const serial = formatPlayerSerial(matched.player_code, matched.id);
    if (matched.auction_status === "SOLD") {
      showToast("err", `${serial} (${matched.full_name}) is already SOLD.`);
      return;
    }
    setPnoInput("");
    setPnoFocused(false);
    pnoInputRef.current?.blur();
    stageMainRef.current?.focus({ preventScroll: true });
    runAction(
      "select-player",
      { player_id: matched.id },
      `Loaded ${serial} — ${matched.full_name}`
    );
  };

  const handleLoadByPno = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = pnoInput.trim();
    if (!raw) return;
    if (matchedPnoPlayers.length === 0) {
      showToast("err", `No approved player found matching "${raw}".`);
      return;
    }
    const firstAvailable =
      matchedPnoPlayers.find((p) => p.auction_status !== "SOLD") || matchedPnoPlayers[0];
    handleSelectSearchedPlayer(firstAvailable);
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

  const openConfirmResetDemo = () => {
    if (!tournament.is_demo) return;
    setConfirmState({
      open: true,
      title: "Reset Demo Auction",
      message:
        "Reset your Demo Auction back to its original fresh starting state? All sold/unsold progress, purse edits, and squads in your demo will be restored to the starting setup. Your real tournaments are never affected.",
      confirmLabel: "Reset Demo",
      variant: "gold",
      action: async () => {
        setConfirmState(null);
        setActiveDrawer(null);
        await runAction("reset-demo", {}, "Demo reset to fresh starting state!");
        await fetchRoster();
      },
    });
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
      {/* Festive SOLD Celebration Animation — triggers ONLY on SOLD verdict */}
      <CelebrationBurst triggerKey={soldBurstKey} />

      {/* Balanced Light Stadium Overlay — Stadium Architecture & Floodlights Clearly Visible */}
      <div className="pointer-events-none fixed inset-0 ipl-arena-overlay" />

      {/* Top Team Logo Scrolling Bar on Public / YouTube Live Display Mode */}
      {forcedPublic && teams.length > 0 && (
        <div className="relative z-30 shrink-0">
          <TopTeamLogoBar teams={teams} compact />
        </div>
      )}

      {/* ===================================================================== */}
      {/* REGAL CHAMPIONSHIP HEADER — BIG LOGO TOP-LEFT + CENTERED HEADING      */}
      {/* ===================================================================== */}
      <header className="relative z-20 ipl-header-clean shrink-0">
        <div className="w-full max-w-[1640px] mx-auto px-4 sm:px-8 xl:px-12 pt-3 pb-2 grid grid-cols-[auto_1fr_auto] lg:grid-cols-[1fr_auto_1fr] items-center gap-3">
          {/* Left Top Corner: Big Prominent Tournament Logo + Back & Reset Demo */}
          <div className="flex items-center justify-start gap-3 min-w-0">
            <div
              data-testid="header-tournament-logo"
              className="w-16 h-16 sm:w-20 sm:h-20 xl:w-24 xl:h-24 rounded-2xl bg-white border-2 border-amber-400 p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-[0_8px_28px_rgba(245,185,42,0.42)]"
            >
              <SafeImage
                src={tournamentLogo}
                alt={tournament.name}
                className="w-full h-full object-contain"
                fallback={
                  <span className="font-display text-xl font-black text-[#163d8a] tracking-wider">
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
            {canOperate && (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1.5">
                <Link
                  to={`/dashboard/tournaments/${tournament.id}`}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white backdrop-blur-md transition shrink-0"
                  title="Back to Tournament Management"
                >
                  <ArrowLeft className="w-4 h-4" />
                </Link>
                {tournament.is_demo && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={openConfirmResetDemo}
                    title="Reset your personal Demo Auction to its original starting state"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold shadow-md transition shrink-0 disabled:opacity-45"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Demo</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Center Column: Perfectly Centered Main Auction Heading */}
          <div className="flex items-center justify-center min-w-0 text-center">
            <div className="min-w-0 text-center">
              <h1 className="font-display text-lg sm:text-2xl xl:text-[1.85rem] font-extrabold uppercase tracking-[0.1em] text-white truncate drop-shadow-[0_2px_12px_rgba(4,12,32,0.9)]">
                {tournament.name}
              </h1>
              <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-200/90 truncate">
                {tournament.season}
                {tournament.venue || tournament.location
                  ? ` • ${tournament.venue || tournament.location}`
                  : " • LIVE AUCTION"}
              </div>
            </div>
          </div>

          {/* Right Column: LIVE AUCTION Pill + Sound Toggle + Share */}
          <div className="flex items-center justify-end gap-2 shrink-0">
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
              <div className="px-4 py-2 rounded-full bg-[#102759]/95 border border-amber-400/70 text-xs font-bold text-amber-200 shadow-xl backdrop-blur-md">
                Team Key:{" "}
                <span className="font-display font-black text-white uppercase tracking-wider">
                  {teamSearchBuffer}
                </span>
                {teamSearchMatchIndices.length > 1
                  ? ` → Matches: ${teamSearchMatchIndices
                      .map((idx) => teams[idx]?.short_name)
                      .filter(Boolean)
                      .join(", ")} (type next letter)`
                  : teamSearchMatchIndices.length === 1
                  ? ` → ${teams[teamSearchMatchIndices[0]]?.short_name}`
                  : " (no matching team)"}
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
      <main
        ref={stageMainRef}
        tabIndex={-1}
        className="relative z-10 flex-1 min-h-0 flex items-center justify-center overflow-y-auto focus:outline-none"
      >
        <div className="w-full max-w-[1540px] mx-auto px-4 sm:px-6 xl:px-8 py-2 flex flex-col items-center justify-center">
          <AnimatePresence mode="wait">
            {currentPlayer ? (
              <motion.div
                key={currentPlayer.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="w-full grid grid-cols-1 lg:grid-cols-[340px_305px_305px] xl:grid-cols-[390px_340px_340px] justify-center gap-5 xl:gap-7 items-center"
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
                      <div className="ipl-gold-ribbon px-8 py-2 font-display text-sm sm:text-base xl:text-[1.1rem] font-black uppercase tracking-[0.16em] leading-none">
                        {highestBidder
                          ? "CURRENT BID"
                          : displaySettings.show_base_price
                          ? "BASE PRICE"
                          : "OPENING BID"}
                      </div>
                    </div>

                    {/* Hero Metallic Gold Price */}
                    {(() => {
                      const bidText = highestBidder
                        ? formatCurrency(session.current_bid, sym)
                        : displaySettings.show_base_price
                        ? formatCurrency(currentPlayer.base_price, sym)
                        : "OPEN";
                      const bidSizeCls =
                        bidText.length >= 11
                          ? "text-4xl lg:text-[2.75rem] xl:text-[3.4rem]"
                          : bidText.length >= 9
                          ? "text-[2.6rem] lg:text-[3.1rem] xl:text-[3.85rem]"
                          : "text-[2.95rem] lg:text-[3.55rem] xl:text-[4.35rem]";
                      return (
                        <motion.div
                          key={highestBidder ? session.current_bid : currentPlayer.base_price}
                          initial={{ scale: 1.07 }}
                          animate={{ scale: 1 }}
                          transition={{ duration: 0.22 }}
                          className={`font-display ${bidSizeCls} font-extrabold tracking-tight leading-none tabular-nums ipl-gold-text`}
                        >
                          {bidText}
                        </motion.div>
                      );
                    })()}

                    {/* Prominent Highlighted Bidding Team Block */}
                    <div className="w-full pt-2 border-t border-yellow-300/30 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-yellow-200/90">
                        BIDDING TEAM
                      </div>

                      {highestBidder ? (
                        <div className="flex items-center justify-center gap-3 px-1">
                          <div className="w-12 h-12 rounded-full bg-white border-2 border-[#e8bc35] p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                            <SafeImage
                              src={resolveMediaUrl(highestBidder.logo) || CRICKET_TEAM_FALLBACK}
                              alt={highestBidder.short_name}
                              className="w-full h-full object-contain rounded-full"
                              fallback={
                                <img
                                  src={CRICKET_TEAM_FALLBACK}
                                  alt={highestBidder.short_name}
                                  className="w-full h-full object-contain rounded-full"
                                />
                              }
                            />
                          </div>
                          <div className="text-left min-w-0">
                            <div className="font-display text-xl xl:text-[1.7rem] font-extrabold leading-snug line-clamp-2 ipl-team-name-glow">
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
                          {featuredTeam
                            ? formatCurrency(featuredTeam.max_bid_allowed, sym)
                            : formatCurrency(0, sym)}
                        </div>
                      </div>
                      <div className="px-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-200/85">
                          TEAM BALANCE
                        </div>
                        <div className="font-display text-sm xl:text-base font-extrabold text-[#f4ca44] mt-0.5 tabular-nums">
                          {featuredTeam
                            ? formatCurrency(featuredTeam.remaining_purse, sym)
                            : formatCurrency(0, sym)}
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
                          src={playerPhoto || CRICKET_PLAYER_FALLBACK}
                          alt={currentPlayer.full_name}
                          className="w-full h-full object-cover object-top"
                          fallback={
                            <img
                              src={CRICKET_PLAYER_FALLBACK}
                              alt={currentPlayer.full_name}
                              className="w-full h-full object-cover object-top"
                            />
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
                <section className="order-2 lg:order-1 w-full lg:h-[420px] xl:h-[455px] ipl-luxury-card rounded-2xl px-3 xl:px-4 py-3.5 xl:py-4 flex flex-col justify-between">
                  {/* Top Angled Metallic Gold Ribbon — Playing Role (Noticeably Larger for Live Broadcast & YouTube) */}
                  <div className="relative z-10 flex justify-center shrink-0">
                    <div className="ipl-gold-ribbon px-8 py-2 font-display text-base sm:text-lg xl:text-[1.3rem] font-black uppercase tracking-[0.14em] leading-none">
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
                          ? "text-xl xl:text-[1.75rem] tracking-[0.02em]"
                          : longestWord >= 10
                          ? "text-2xl xl:text-[2.05rem] tracking-[0.03em]"
                          : "text-[1.7rem] xl:text-[2.35rem] tracking-[0.04em]";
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
                      <div className="flex items-center justify-between gap-2 py-1.5 xl:py-2">
                        <div className="flex items-center gap-1.5 text-blue-200/90 shrink-0">
                          <Calendar className="w-3.5 h-3.5 text-[#f4ca44] shrink-0" />
                          <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-[0.04em] whitespace-nowrap">AGE</span>
                        </div>
                        <span className="font-display text-base xl:text-xl font-extrabold uppercase text-[#f4ca44] min-w-0 flex-1 text-right leading-tight break-words">
                          {currentPlayer.age ? `${currentPlayer.age} YEARS` : "—"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_city && (
                      <div className="flex items-center justify-between gap-2 py-1.5 xl:py-2">
                        <div className="flex items-center gap-1.5 text-blue-200/90 shrink-0">
                          <MapPin className="w-3.5 h-3.5 text-[#f4ca44] shrink-0" />
                          <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-[0.04em] whitespace-nowrap">
                            {displaySettings.show_overseas && currentPlayer.is_overseas
                              ? "OVERSEAS • CITY"
                              : "CITY"}
                          </span>
                        </div>
                        <span className="font-display text-base xl:text-xl font-bold text-white min-w-0 flex-1 text-right leading-tight break-words">
                          {currentPlayer.city || "—"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_batting_style && (
                      <div className="flex items-center justify-between gap-2 py-1.5 xl:py-2">
                        <div className="flex items-center gap-1.5 text-blue-200/90 shrink-0">
                          <Activity className="w-3.5 h-3.5 text-[#f4ca44] shrink-0" />
                          <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-[0.04em] whitespace-nowrap">
                            BATTING
                          </span>
                        </div>
                        <span className="font-display text-base xl:text-xl font-bold text-white min-w-0 flex-1 text-right leading-tight break-words">
                          {currentPlayer.batting_style_display || "—"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_bowling_style && (
                      <div className="flex items-center justify-between gap-2 py-1.5 xl:py-2">
                        <div className="flex items-center gap-1.5 text-blue-200/90 shrink-0">
                          <Crosshair className="w-3.5 h-3.5 text-[#f4ca44] shrink-0" />
                          <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-[0.04em] whitespace-nowrap">
                            BOWLING
                          </span>
                        </div>
                        <span className="font-display text-base xl:text-xl font-bold text-white min-w-0 flex-1 text-right leading-tight break-words">
                          {currentPlayer.bowling_style_display || "—"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_category && (
                      <div className="flex items-center justify-between gap-2 py-1.5 xl:py-2">
                        <div className="flex items-center gap-1.5 text-blue-200/90 shrink-0">
                          <Star className="w-3.5 h-3.5 text-[#f4ca44] shrink-0" />
                          <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-[0.04em] whitespace-nowrap">
                            CATEGORY
                          </span>
                        </div>
                        <span className="font-display text-base xl:text-xl font-extrabold uppercase text-[#f4ca44] min-w-0 flex-1 text-right leading-tight break-words">
                          {currentPlayer.category_tier_display || currentPlayer.category_name || "Silver Player"}
                        </span>
                      </div>
                    )}

                    {displaySettings.show_stats && hasPlayerStats && (
                      <div className="flex items-center justify-between gap-2 py-1.5 xl:py-2">
                        <div className="flex items-center gap-1.5 text-blue-200/90 shrink-0">
                          <Trophy className="w-3.5 h-3.5 text-[#f4ca44] shrink-0" />
                          <span className="text-[10px] xl:text-[11px] font-bold uppercase tracking-[0.04em] whitespace-nowrap">
                            STATS
                          </span>
                        </div>
                        <span className="font-display text-base xl:text-xl font-bold text-white tabular-nums min-w-0 flex-1 text-right leading-tight break-words">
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
                <div className="relative z-10 flex items-center justify-center gap-4 flex-wrap">
                  <motion.div
                    initial={{ scale: 1.45, rotate: -4 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 260, damping: 16 }}
                    className="inline-flex items-center gap-4 px-10 sm:px-14 py-3 sm:py-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-600 border-2 border-amber-300 text-white font-display text-5xl sm:text-7xl font-black uppercase tracking-[0.24em] shadow-[0_0_52px_rgba(16,185,129,0.8)]"
                  >
                    <CheckCircle2 className="w-10 h-10 sm:w-14 sm:h-14 text-amber-200 shrink-0" />
                    <span>SOLD</span>
                    <Sparkles className="w-8 h-8 sm:w-12 sm:h-12 text-amber-200 shrink-0" />
                  </motion.div>
                  {session.last_action_payload?.is_rtm && (
                    <span className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-amber-400 text-slate-950 font-display text-base font-black uppercase tracking-[0.18em] shadow-lg">
                      <Award className="w-5 h-5" /> RTM MATCHED
                    </span>
                  )}
                </div>

                <div className="relative z-10 mt-6 flex flex-col sm:flex-row items-center justify-center gap-8 sm:gap-12">
                  <div className="flex flex-col items-center">
                    <div className="ipl-gold-rect-frame">
                      <div className="ipl-gold-rect-inner">
                        <div className="w-40 h-48 rounded-[14px] overflow-hidden bg-blue-950">
                          <SafeImage
                            src={
                              resolveMediaUrl(session.last_action_payload?.player?.photo) ||
                              CRICKET_PLAYER_FALLBACK
                            }
                            alt={session.last_action_payload?.player?.full_name || "Player"}
                            className="w-full h-full object-cover object-top"
                            fallback={
                              <img
                                src={CRICKET_PLAYER_FALLBACK}
                                alt={session.last_action_payload?.player?.full_name || "Player"}
                                className="w-full h-full object-cover object-top"
                              />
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
                            formatPlayerSerial(
                              session.last_action_payload.player.player_code,
                              session.last_action_payload.player.id
                            ),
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
                      <div className="w-12 h-12 rounded-full bg-white border border-amber-400 p-1 overflow-hidden flex items-center justify-center shrink-0">
                        <SafeImage
                          src={
                            resolveMediaUrl(session.last_action_payload?.team?.logo) ||
                            CRICKET_TEAM_FALLBACK
                          }
                          alt={session.last_action_payload?.team?.short_name || "Team"}
                          className="w-full h-full object-contain rounded-full"
                          fallback={
                            <img
                              src={CRICKET_TEAM_FALLBACK}
                              alt={session.last_action_payload?.team?.short_name || "Team"}
                              className="w-full h-full object-contain rounded-full"
                            />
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
                        session.last_action_payload?.player?.player_code &&
                        formatPlayerSerial(
                          session.last_action_payload.player.player_code,
                          session.last_action_payload.player.id
                        ),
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
              /* TOURNAMENT OPENING BANNER — BIG CLEAN LOGO ONLY             */
              /* (Shows Completed Summary only after auction finishes)       */
              /* =========================================================== */
              <motion.div
                key="standby-card"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3 }}
                className="w-full max-w-2xl mx-auto flex flex-col items-center justify-center text-center py-2"
              >
                <div
                  data-testid="starting-screen-logo"
                  className="w-64 h-64 sm:w-80 sm:h-80 rounded-[32px] bg-white border-4 border-amber-400 p-4 flex items-center justify-center mx-auto shadow-[0_20px_60px_rgba(245,185,42,0.45)] overflow-hidden"
                >
                  <SafeImage
                    src={tournamentLogo}
                    alt={tournament.name}
                    className="w-full h-full object-contain"
                    fallback={<Trophy className="w-28 h-28 text-[#163d8a]" />}
                  />
                </div>

                {session.status === "COMPLETED" ? (
                  <div className="mt-6 w-full ipl-glass-panel rounded-3xl p-6 text-center">
                    <div className="text-xs font-bold uppercase tracking-[0.26em] text-amber-300">
                      AUCTION COMPLETED
                    </div>
                    <h2 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-white">
                      {tournament.name}
                    </h2>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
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
                  </div>
                ) : (
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    {canOperate && session.status === "NOT_STARTED" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runAction("start", {}, "Live auction started!")}
                        className="px-7 py-3 rounded-xl ipl-gold-btn font-display text-sm font-black uppercase tracking-wider inline-flex items-center gap-2 shadow-xl transition disabled:opacity-40"
                      >
                        <Play className="w-4 h-4" /> Start Live Auction
                      </button>
                    )}
                    {canOperate && counts.remaining_count === 0 && counts.unsold_count > 0 && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={openConfirmReauction}
                        className="px-6 py-2.5 rounded-xl ipl-gold-btn font-display text-xs font-black uppercase tracking-wider inline-flex items-center gap-2 shadow-xl transition disabled:opacity-40"
                      >
                        <RefreshCw className="w-4 h-4" /> Re-Auction Unsold ({counts.unsold_count})
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* ===================================================================== */}
      {/* ONE SINGLE UNIFIED CHAMPIONSHIP BOTTOM COMMAND BAR                    */}
      {/* LEFT: [Compact PNO/Name][NEW PLAYER][▲/▼] | [RTM][PTS][SOLD][UNSOLD][UNDO][REDO][RE-AUCTION] | [TEAMS] | [T][P][M][F] */}
      {/* ===================================================================== */}
      <footer className="relative z-20 ipl-single-footer shrink-0">
        <div className="w-full max-w-[1680px] mx-auto px-2 sm:px-3 xl:px-4 py-2 flex flex-wrap xl:flex-nowrap items-center justify-between gap-1.5">
          {/* SEGMENT 1 (EXTREME LEFT): Compact PNO/Name + NEW PLAYER + ▲/▼ + RTM | PTS | SOLD | UNSOLD | UNDO | REDO */}
          {canOperate && (
            <div className="flex flex-wrap xl:flex-nowrap items-center gap-1 max-w-full xl:shrink-0 pr-2 xl:border-r border-blue-300/20">
              {/* Compact Single Inline PNO / Name Search Box (NO popup) */}
              <div className="relative shrink-0">
                <form
                  onSubmit={handleLoadByPno}
                  className={`flex items-center h-8 xl:h-9 rounded-md px-1.5 gap-1 border transition ${
                    pnoFocused || pnoInput.trim()
                      ? "bg-[#0b2358] border-[#f4ca44] ring-1 ring-[#f4ca44]/50"
                      : "bg-[#061331] border-blue-300/35 focus-within:border-[#f4ca44]"
                  }`}
                >
                  <Search className="w-3 h-3 text-amber-300 shrink-0 pointer-events-none" />
                  <input
                    ref={pnoInputRef}
                    type="text"
                    value={pnoInput}
                    onFocus={() => setPnoFocused(true)}
                    onBlur={() => {
                      window.setTimeout(() => setPnoFocused(false), 160);
                    }}
                    onChange={(e) => {
                      setPnoInput(e.target.value);
                      setPnoFocused(true);
                    }}
                    placeholder="PNO / Name"
                    aria-label="Search Player Number or Player Name"
                    title="Type Player Number (e.g. 25) or Player Name and press Enter or click a match"
                    className="w-20 sm:w-24 xl:w-24 bg-transparent text-xs font-semibold text-white placeholder:text-blue-200/55 focus:outline-none"
                  />
                  {pnoInput && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setPnoInput("")}
                      aria-label="Clear player search"
                      className="text-blue-200 hover:text-white"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </form>

                {/* Inline Search Results List directly above the single PNO/Name input */}
                {pnoFocused && pnoInput.trim() && (
                  <div className="absolute left-0 bottom-full mb-2 w-72 sm:w-80 rounded-xl bg-[#08173c]/98 border border-amber-400/55 shadow-2xl backdrop-blur-md overflow-hidden z-50">
                    {matchedPnoPlayers.length === 0 ? (
                      <div className="px-3 py-2.5 text-xs text-blue-200/75">
                        No matching player for &ldquo;{pnoInput.trim()}&rdquo;
                      </div>
                    ) : (
                      <div className="divide-y divide-blue-400/15 max-h-64 overflow-y-auto ipl-scrollbar">
                        {matchedPnoPlayers.map((mp) => {
                          const serial = formatPlayerSerial(mp.player_code, mp.id);
                          const isSold = mp.auction_status === "SOLD";
                          return (
                            <button
                              key={mp.id}
                              type="button"
                              disabled={busy || isSold}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                if (!busy && !isSold) handleSelectSearchedPlayer(mp);
                              }}
                              className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition ${
                                isSold
                                  ? "bg-slate-900/50 text-blue-200/45 cursor-not-allowed"
                                  : "hover:bg-blue-700/80 text-white cursor-pointer"
                              }`}
                            >
                              <div className="min-w-0 flex items-center gap-2">
                                <span className="font-mono font-extrabold text-amber-300 shrink-0">
                                  {serial}
                                </span>
                                <span className="font-semibold truncate">{mp.full_name}</span>
                              </div>
                              <span
                                className={`text-[10px] font-bold uppercase shrink-0 ${
                                  isSold ? "text-rose-300/70" : "text-blue-200/85"
                                }`}
                              >
                                {isSold ? "SOLD" : mp.role_display}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => runAction("next-player", {}, "Next player loaded")}
                title="Bring New / Next Player onto the podium"
                className="h-8 xl:h-9 px-2.5 rounded-md ipl-gold-btn font-display text-[10px] xl:text-[11px] font-black uppercase tracking-wider transition shrink-0 disabled:opacity-40 whitespace-nowrap"
              >
                NEW PLAYER
              </button>

              {/* Compact Stacked Bid Up / Down Arrows */}
              <div className="flex flex-col gap-0.5 shrink-0">
                <button
                  type="button"
                  disabled={busy || !currentPlayer}
                  onClick={handleBidUpAction}
                  title={`Raise Bid +${formatCurrency(activeIncrement, sym)} (↑)`}
                  className="w-5 h-[16px] rounded bg-[#102554] hover:bg-blue-700 border border-amber-400/50 text-amber-300 flex items-center justify-center transition disabled:opacity-35"
                >
                  <ChevronUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={busy || !highestBidder}
                  onClick={handleBidDownAction}
                  title={`Lower Bid -${formatCurrency(tournamentIncrement, sym)} (↓)`}
                  className="w-5 h-[16px] rounded bg-[#102554] hover:bg-blue-700 border border-blue-300/35 text-blue-200 flex items-center justify-center transition disabled:opacity-35"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>

              <span className="h-6 w-px bg-blue-300/25 mx-0.5 shrink-0" />

              {!isLive && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction("start", {}, "Auction started")}
                  title="Start Live Auction"
                  className="h-8 xl:h-9 px-2 rounded-md bg-blue-600 hover:bg-blue-500 border border-blue-300/50 text-white font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider transition disabled:opacity-40"
                >
                  START
                </button>
              )}

              <button
                type="button"
                disabled={busy || !currentPlayer || teams.length === 0}
                onClick={handleOpenRtmModal}
                title="Exercise Right To Match (RTM)"
                className="h-8 xl:h-9 px-2 rounded-md bg-[#0f2454] hover:bg-blue-700 border border-amber-400/55 text-amber-200 font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider transition disabled:opacity-35"
              >
                RTM
              </button>

              {/* Single Inline Points Input Box — Enter confirms/raises bid ONLY (NEVER marks SOLD!) */}
              <div
                title={`Points box — enter custom increment for next bid only (press Enter to confirm bid; auto-resets to default +${formatCurrency(
                  tournamentIncrement,
                  sym
                )} after that bid)`}
                className={`flex items-center h-8 xl:h-9 rounded-md px-1.5 gap-1 border transition shrink-0 ${
                  hasManualStep
                    ? "bg-[#0b2358] border-[#f4ca44] ring-1 ring-[#f4ca44]/50"
                    : "bg-[#061331] border-blue-300/35 focus-within:border-[#f4ca44]"
                }`}
              >
                <span className="text-[9px] font-extrabold uppercase tracking-wider text-amber-300 select-none">
                  PTS
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={manualStepInput}
                  onChange={(e) => setManualStepInput(e.target.value.replace(/[^\d]/g, ""))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.stopPropagation();
                      if (currentPlayer && (selectedTeam || highestBidder)) {
                        handleBidUpAction();
                      }
                      e.currentTarget.blur();
                      stageMainRef.current?.focus({ preventScroll: true });
                    }
                  }}
                  placeholder={`${tournamentIncrement}`}
                  aria-label="Points"
                  className="w-12 xl:w-[54px] bg-transparent text-xs font-mono font-bold text-white placeholder:text-blue-200/55 focus:outline-none"
                />
                {hasManualStep && (
                  <button
                    type="button"
                    onClick={() => setManualStepInput("")}
                    title="Clear custom points"
                    className="text-blue-200 hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={busy || !isLive || !currentPlayer || !highestBidder}
                onClick={handleInstantSold}
                title="Mark player SOLD to leading franchise"
                className="h-8 xl:h-9 px-2 rounded-md bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/50 text-white font-display text-[10px] xl:text-[11px] font-black uppercase tracking-wider transition disabled:opacity-35"
              >
                SOLD
              </button>

              <button
                type="button"
                disabled={busy || !currentPlayer}
                onClick={openConfirmUnsold}
                title="Mark current player UNSOLD"
                className="h-8 xl:h-9 px-2 rounded-md bg-rose-600 hover:bg-rose-500 border border-rose-300/50 text-white font-display text-[10px] xl:text-[11px] font-black uppercase tracking-wider transition disabled:opacity-35"
              >
                UNSOLD
              </button>

              <button
                type="button"
                disabled={busy || !canUndoAction}
                onClick={openConfirmUndo}
                title="Undo last bid or SOLD/UNSOLD"
                className="h-8 xl:h-9 px-2 rounded-md bg-[#0d1f49] hover:bg-[#16316e] border border-blue-300/30 text-blue-100 font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider transition disabled:opacity-35"
              >
                UNDO
              </button>

              <button
                type="button"
                disabled={busy || !canRedoAction}
                onClick={handleRedoAction}
                title="Redo previously undone action"
                className="h-8 xl:h-9 px-2 rounded-md bg-[#0d1f49] hover:bg-[#16316e] border border-blue-300/30 text-blue-100 font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider transition disabled:opacity-35"
              >
                REDO
              </button>

              <button
                type="button"
                disabled={busy || counts.unsold_count === 0}
                onClick={openConfirmReauction}
                title={
                  counts.unsold_count > 0
                    ? `Bring all ${counts.unsold_count} unsold player(s) back for another round`
                    : "No unsold players to re-auction yet"
                }
                className="h-8 xl:h-9 px-2 rounded-md bg-[#0f2454] hover:bg-blue-700 border border-amber-400/55 text-amber-200 font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider whitespace-nowrap transition disabled:opacity-35"
              >
                RE-AUCTION ({counts.unsold_count})
              </button>
            </div>
          )}
          {!canOperate && !user && !forcedPublic && (
            <div className="flex items-center shrink-0 pr-2 border-r border-blue-300/20">
              <Link
                to={`/login?next=${encodeURIComponent(location.pathname)}`}
                title="Sign in as organizer/operator to unlock PNO, NEW PLAYER, RTM, POINTS, SOLD, UNSOLD, UNDO/REDO & Manage controls"
                className="h-7 xl:h-8 px-2.5 xl:px-3 rounded-md bg-amber-400/15 hover:bg-amber-400/25 border border-[#f4ca44]/60 text-[#f4ca44] font-display text-[10px] xl:text-[11px] font-extrabold uppercase tracking-wider inline-flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <Gavel className="w-3 h-3" /> Unlock Operator Keys
              </Link>
            </div>
          )}

          {/* SEGMENT 2 (Everyone): Compact Team Shortcut Codes (highlights matches during multi-team keyword prefix) */}
          <div className="flex-1 min-w-0 flex items-center justify-start xl:justify-center gap-1 overflow-x-auto ipl-scrollbar py-0.5">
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
                const isKeywordCandidate =
                  teamSearchMatchIndices.length > 1 && teamSearchMatchIndices.includes(idx);

                return (
                  <button
                    key={t.team_id}
                    ref={(el) => {
                      teamButtonRefs.current[idx] = el;
                    }}
                    type="button"
                    disabled={canOperate && busy}
                    onClick={() => {
                      if (canOperate && currentPlayer) {
                        clearTeamKeywordState();
                        handleTeamClickBid(idx);
                      } else {
                        setDrawerInitialTeamId(t.team_id);
                        setActiveDrawer("T");
                      }
                    }}
                    onDoubleClick={() => {
                      setDrawerInitialTeamId(t.team_id);
                      setActiveDrawer("T");
                    }}
                    title={
                      canOperate && currentPlayer
                        ? `Click or type "${t.short_name}" to bid +${formatCurrency(
                            activeIncrement,
                            sym
                          )} for ${t.team_name} (Double-click to view squad) • Balance: ${formatCurrency(
                            t.remaining_purse,
                            sym
                          )} • Max Bid: ${formatCurrency(t.max_bid_allowed, sym)}`
                        : `Click to view ${t.team_name} squad & purse (${formatCurrency(
                            t.remaining_purse,
                            sym
                          )})`
                    }
                    className={`h-7 xl:h-8 min-w-[34px] px-1.5 xl:px-2 rounded border flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                      isKeywordCandidate
                        ? "bg-amber-400/25 border-amber-300 text-amber-100 ring-2 ring-amber-300/80"
                        : isLeading
                        ? "bg-blue-600 border-[#f4ca44] text-white ring-1 ring-[#f4ca44]/70"
                        : isSelected
                        ? "bg-blue-800/90 border-sky-300 text-white"
                        : "bg-[#0d1f49]/95 border-blue-300/25 text-blue-100 hover:border-[#f4ca44] hover:bg-[#152f69] hover:text-white"
                    } ${canOperate ? "active:scale-95 disabled:opacity-60" : ""}`}
                  >
                    <span className="font-display text-[11px] font-extrabold tracking-wider">
                      {t.short_name}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* SEGMENT 3 (Far Right): Compact Single-Letter Keys T | R | P | M | F */}
          <div className="shrink-0 pl-2 xl:border-l border-blue-300/20 flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setDrawerInitialTeamId(null);
                setActiveDrawer(activeDrawer === "T" ? null : "T");
              }}
              title="T — Teams & Purchased Squads"
              className={`w-8 h-8 xl:w-9 xl:h-9 rounded-md font-display font-black text-xs border transition flex items-center justify-center shrink-0 ${
                activeDrawer === "T"
                  ? "ipl-gold-btn"
                  : "bg-[#0d1f49] hover:bg-blue-700 text-white border-blue-300/30"
              }`}
            >
              T
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "R" ? null : "R")}
              title="R — Retained / Pre-Purchased Players by Team"
              className={`w-8 h-8 xl:w-9 xl:h-9 rounded-md font-display font-black text-xs border transition flex items-center justify-center shrink-0 ${
                activeDrawer === "R"
                  ? "ipl-gold-btn"
                  : "bg-[#0d1f49] hover:bg-blue-700 text-amber-200 border-amber-400/45"
              }`}
            >
              R
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer(activeDrawer === "P" ? null : "P")}
              title="P — Players Pool & Filters"
              className={`w-8 h-8 xl:w-9 xl:h-9 rounded-md font-display font-black text-xs border transition flex items-center justify-center shrink-0 ${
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
                className={`w-8 h-8 xl:w-9 xl:h-9 rounded-md font-display font-black text-xs border transition flex items-center justify-center shrink-0 ${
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
              className={`w-8 h-8 xl:w-9 xl:h-9 rounded-md font-display font-black text-xs border transition flex items-center justify-center shrink-0 ${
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

      {/* Bottom Sold Player Scrolling Footer on Public / YouTube Live Display Mode */}
      {forcedPublic && (
        <div className="relative z-30 shrink-0">
          <BottomSoldPlayerTicker
            soldPlayers={state.sold_players_ticker || []}
            tournamentName={tournament.name}
            compact
          />
        </div>
      )}

      {/* ===================================================================== */}
      {/* T (TEAMS), P (PLAYERS 4-COL GRID), AND M (MANAGE) PANELS              */}
      {/* ===================================================================== */}
      <AuctionQuickDrawers
        activeDrawer={activeDrawer}
        onClose={() => {
          setActiveDrawer(null);
          setDrawerInitialTeamId(null);
        }}
        onOpenDrawer={(d) => setActiveDrawer(d)}
        initialTeamId={drawerInitialTeamId}
        onRequestConfirmResetDemo={tournament.is_demo ? openConfirmResetDemo : undefined}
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
                      {currentPlayer.full_name} (
                      {formatPlayerSerial(currentPlayer.player_code, currentPlayer.id)}) • Match at{" "}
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
