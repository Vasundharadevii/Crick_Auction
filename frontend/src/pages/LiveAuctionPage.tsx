import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Trophy,
  Radio,
  Wifi,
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
} from "lucide-react";
import { api, extractErrorMessage, formatCurrency, resolveMediaUrl } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { useAuctionSocket } from "../hooks/useAuctionSocket";
import { Player, PlayerCategory } from "../types";
import { ConfirmModal } from "../components/ConfirmModal";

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
  const [bidStep, setBidStep] = useState<number>(5000);
  const [exactBidInput, setExactBidInput] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [queueOpen, setQueueOpen] = useState<boolean>(false);
  const [queueTab, setQueueTab] = useState<"UPCOMING" | "SOLD" | "UNSOLD">("UPCOMING");
  const [queueSearch, setQueueSearch] = useState<string>("");
  const [players, setPlayers] = useState<Player[]>([]);
  const [categories, setCategories] = useState<PlayerCategory[]>([]);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    variant: "danger" | "gold" | "primary";
    action: () => Promise<void>;
  } | null>(null);

  const teamButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Keep hideControls in sync if navigating between /operator and /display
  useEffect(() => {
    if (location.pathname.endsWith("/operator")) {
      setHideControls(false);
    } else if (searchParams.get("view") === "public") {
      setHideControls(true);
    }
  }, [location.pathname, searchParams]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Load player roster when operator opens Queue Drawer or after state updates
  const fetchRoster = useCallback(async () => {
    if (!tournamentId || !isAuthorizedOperator) return;
    try {
      const [pRes, cRes] = await Promise.all([
        api.get<Player[]>(`/players/?tournament=${tournamentId}`),
        api.get<PlayerCategory[]>(`/categories/?tournament=${tournamentId}`),
      ]);
      setPlayers(pRes.data);
      setCategories(cRes.data);
    } catch {
      // non-fatal
    }
  }, [tournamentId, isAuthorizedOperator]);

  useEffect(() => {
    if (isAuthorizedOperator) {
      fetchRoster();
    }
  }, [isAuthorizedOperator, fetchRoster, state?.session.updated_at]);

  // Clamp selectedTeamIndex when teams list changes
  const teams = state?.teams || [];
  useEffect(() => {
    if (teams.length > 0 && selectedTeamIndex >= teams.length) {
      setSelectedTeamIndex(0);
    }
  }, [teams.length, selectedTeamIndex]);

  // Scroll selected team pill smoothly into view in footer
  useEffect(() => {
    const el = teamButtonRefs.current[selectedTeamIndex];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [selectedTeamIndex]);

  // Keyboard navigation (Left Arrow & Right Arrow) for team selection
  useEffect(() => {
    if (!showOperatorControls || teams.length === 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSelectedTeamIndex((prev) => (prev - 1 + teams.length) % teams.length);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setSelectedTeamIndex((prev) => (prev + 1) % teams.length);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showOperatorControls, teams.length]);

  const showToast = (type: "ok" | "err", text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 4000);
  };

  const runAction = async (
    endpoint: string,
    payload: Record<string, any> = {},
    okMsg?: string
  ) => {
    if (!tournamentId) return;
    setBusy(true);
    try {
      const res = await api.post(`/auction/${tournamentId}/${endpoint}/`, payload);
      setState(res.data);
      if (okMsg) showToast("ok", okMsg);
    } catch (err: any) {
      showToast("err", extractErrorMessage(err, "Action failed."));
    } finally {
      setBusy(false);
    }
  };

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
      <div className="min-h-screen bg-[#f4f7f9] flex flex-col items-center justify-center p-6 text-slate-700">
        <div className="w-12 h-12 rounded-full border-4 border-teal-200 border-t-teal-700 animate-spin" />
        <p className="mt-4 font-display text-lg font-semibold text-slate-700">
          Connecting to Live Auction...
        </p>
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="min-h-screen bg-[#f4f7f9] flex flex-col items-center justify-center p-6 text-center">
        <div className="surface-elevated rounded-2xl p-8 max-w-md w-full">
          <AlertCircle className="w-11 h-11 text-red-500 mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold text-slate-900">Auction Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{error || "Tournament not found."}</p>
          <button
            onClick={() => refreshState()}
            className="mt-5 px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const { tournament, settings, session, current_player, highest_bidder, counts } = state;
  const sym = tournament.currency_symbol || "₹";
  const tournamentLogo = resolveMediaUrl(tournament.logo);
  const playerPhoto = resolveMediaUrl(current_player?.photo);
  const selectedTeam = teams[selectedTeamIndex] || null;
  const isLive = session.status === "LIVE";

  const showSoldOverlay = session.last_action_type === "SOLD" && !current_player;
  const showUnsoldOverlay = session.last_action_type === "UNSOLD" && !current_player;

  // Compute target bid for the selected team
  const targetBidAmount = (() => {
    if (!current_player) return 0;
    const parsedExact = Number(exactBidInput);
    if (exactBidInput.trim() !== "" && !Number.isNaN(parsedExact) && parsedExact > 0) {
      return parsedExact;
    }
    if (!highest_bidder || session.current_bid <= 0) {
      return current_player.base_price;
    }
    return session.current_bid + bidStep;
  })();

  const selectedTeamCanBid = Boolean(
    current_player &&
      selectedTeam &&
      highest_bidder?.team_id !== selectedTeam.team_id &&
      targetBidAmount <= selectedTeam.max_bid_allowed &&
      selectedTeam.players_purchased < selectedTeam.max_squad_size &&
      !busy
  );

  const handlePlaceBidForSelected = () => {
    if (!selectedTeam || !current_player) return;
    setExactBidInput("");
    runAction(
      "bid",
      { team_id: selectedTeam.team_id, amount: targetBidAmount },
      `${selectedTeam.short_name} bid ${formatCurrency(targetBidAmount, sym)}`
    );
  };

  return (
    <div className="min-h-screen lg:h-screen flex flex-col justify-between bg-[#f4f7f9] text-slate-900 overflow-x-hidden lg:overflow-hidden">
      {/* TOP BAR — Clean Tournament Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {isAuthorizedOperator && !forcedPublic && (
            <Link
              to={`/dashboard/tournaments/${tournament.id}`}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition shrink-0"
              title="Back to Tournament Management"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
          )}
          <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
            {tournamentLogo ? (
              <img
                src={tournamentLogo}
                alt={tournament.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <Trophy className="w-5 h-5 text-teal-700" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-xl font-extrabold text-slate-900 truncate leading-tight">
              {tournament.name}
            </h1>
            <p className="text-xs text-slate-500 truncate">{tournament.season}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            title={connected ? "Real-time sync connected" : "Reconnecting..."}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide border ${
              isLive
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-slate-100 text-slate-600 border-slate-200"
            }`}
          >
            {connected ? (
              <Radio className={`w-3.5 h-3.5 ${isLive ? "text-emerald-600 animate-pulse" : ""}`} />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-600" />
            )}
            {isLive ? "LIVE" : session.status.replace("_", " ")}
          </span>

          <div className="hidden lg:flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
            <span>R{session.current_round}</span>
            <span className="text-slate-300">|</span>
            <span>
              Sold <strong className="text-teal-700">{counts.sold_count}</strong>/
              {counts.total_players}
            </span>
            <span className="text-slate-300">|</span>
            <span>
              Left <strong className="text-slate-900">{counts.remaining_count}</strong>
            </span>
          </div>

          {isAuthorizedOperator && !forcedPublic && (
            <>
              <button
                type="button"
                onClick={copyPublicDisplayLink}
                title="Copy public viewer-only link"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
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
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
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
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Subtle Toast Banner */}
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="fixed top-20 right-5 z-50"
          >
            <div
              className={`px-4 py-2.5 rounded-xl shadow-lg border text-sm font-medium flex items-center gap-2 ${
                notice.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-red-50 border-red-200 text-red-900"
              }`}
            >
              {notice.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              {notice.text}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MAIN COMMON AUCTION STAGE (Identical for Public Viewers & Operator) */}
      <main className="flex-1 min-h-0 flex items-center justify-center px-4 sm:px-6 py-2.5 overflow-y-auto">
        <div className="w-full max-w-5xl">
          <AnimatePresence mode="wait">
            {current_player ? (
              <motion.div
                key={current_player.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
                className="surface-elevated rounded-2xl overflow-hidden"
              >
                <div className="grid grid-cols-1 md:grid-cols-12">
                  {/* Left: Player Portrait (Consistent 3:4 aspect ratio, fits cleanly above footer) */}
                  <div className="md:col-span-5 bg-gradient-to-b from-[#eef5f4] to-[#e4edf2] p-4 sm:p-5 flex flex-col items-center justify-center border-b md:border-b-0 md:border-r border-slate-200">
                    <div className="w-44 sm:w-52 max-h-[38vh] aspect-[3/4] rounded-2xl overflow-hidden bg-white border-2 border-white shadow-md">
                      {playerPhoto ? (
                        <img
                          src={playerPhoto}
                          alt={current_player.full_name}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-teal-50 text-teal-800 font-display text-5xl font-bold">
                          {current_player.full_name
                            .split(" ")
                            .map((n) => n[0])
                            .slice(0, 2)
                            .join("")}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Clear Player Information & Live Bid Display */}
                  <div className="md:col-span-7 p-4 sm:p-6 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-xs font-bold tracking-wide">
                          {current_player.player_code}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold">
                          {current_player.category_name || "General"}
                        </span>
                        {current_player.is_overseas && (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                            Overseas
                          </span>
                        )}
                      </div>

                      <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight">
                        {current_player.full_name}
                      </h2>

                      {/* Core Cricket Info Grid */}
                      <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2">
                          <div className="text-[11px] font-medium text-slate-500">Playing Role</div>
                          <div className="text-sm sm:text-base font-bold text-slate-900">
                            {current_player.role_display}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2">
                          <div className="text-[11px] font-medium text-slate-500">Age / City</div>
                          <div className="text-sm sm:text-base font-bold text-slate-900">
                            {current_player.age} yrs
                            {current_player.city ? ` • ${current_player.city}` : ""}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2">
                          <div className="text-[11px] font-medium text-slate-500">Batting Hand</div>
                          <div className="text-sm sm:text-base font-bold text-slate-900">
                            {current_player.batting_style_display}
                          </div>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2">
                          <div className="text-[11px] font-medium text-slate-500">Bowling Style</div>
                          <div className="text-sm sm:text-base font-bold text-slate-900">
                            {current_player.bowling_style_display}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Prominent Current Bid & Leading Team Box */}
                    <div className="rounded-2xl bg-[#f0f7f6] border border-teal-200/90 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Base Price:{" "}
                          <span className="text-slate-800">
                            {formatCurrency(current_player.base_price, sym)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-bold uppercase tracking-wider text-teal-800">
                          {highest_bidder ? "Current Bid" : "Opening Bid"}
                        </div>
                        <motion.div
                          key={highest_bidder ? session.current_bid : current_player.base_price}
                          initial={{ scale: 1.06 }}
                          animate={{ scale: 1 }}
                          transition={{ duration: 0.2 }}
                          className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-none mt-1"
                        >
                          {formatCurrency(
                            highest_bidder ? session.current_bid : current_player.base_price,
                            sym
                          )}
                        </motion.div>
                      </div>

                      {/* Leading Team Compact Crest & Short Name */}
                      <div className="sm:text-right flex sm:flex-col items-center sm:items-end gap-2.5 sm:gap-1">
                        {highest_bidder ? (
                          <>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-100 border border-amber-200 px-2.5 py-0.5 rounded-full">
                              Leading Team
                            </span>
                            <div className="flex items-center gap-2 mt-0.5">
                              <div className="w-10 h-10 rounded-full bg-white border-2 border-teal-600 p-0.5 flex items-center justify-center overflow-hidden shadow-sm shrink-0">
                                {resolveMediaUrl(highest_bidder.logo) ? (
                                  <img
                                    src={resolveMediaUrl(highest_bidder.logo) || ""}
                                    alt={highest_bidder.short_name}
                                    className="w-full h-full object-cover rounded-full"
                                  />
                                ) : (
                                  <span className="font-display text-xs font-extrabold text-teal-800">
                                    {highest_bidder.short_name}
                                  </span>
                                )}
                              </div>
                              <div className="font-display text-2xl font-extrabold text-slate-900">
                                {highest_bidder.short_name}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-500">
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
                className="surface-elevated rounded-3xl p-8 sm:p-10 text-center border-2 border-emerald-300 bg-gradient-to-b from-white to-emerald-50/40"
              >
                <span className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-emerald-600 text-white font-display text-sm font-bold uppercase tracking-widest">
                  <CheckCircle2 className="w-4 h-4" /> SOLD
                </span>
                <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-8">
                  <div className="flex flex-col items-center">
                    <div className="w-36 aspect-[3/4] rounded-2xl overflow-hidden bg-slate-100 border-2 border-white shadow-md">
                      {resolveMediaUrl(session.last_action_payload?.player?.photo) ? (
                        <img
                          src={resolveMediaUrl(session.last_action_payload?.player?.photo) || ""}
                          alt={session.last_action_payload?.player?.full_name}
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-display text-4xl font-bold text-teal-800">
                          {session.last_action_payload?.player?.full_name?.[0]}
                        </div>
                      )}
                    </div>
                    <div className="mt-3 font-display text-2xl font-bold text-slate-900">
                      {session.last_action_payload?.player?.full_name}
                    </div>
                    <div className="text-sm text-slate-500">
                      {session.last_action_payload?.player?.player_code} •{" "}
                      {session.last_action_payload?.player?.role_display}
                    </div>
                  </div>

                  <div className="text-center">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Final Bid Price
                    </div>
                    <div className="font-display text-4xl sm:text-5xl font-extrabold text-emerald-700 mt-1">
                      {formatCurrency(session.last_action_payload?.final_price, sym)}
                    </div>
                    <div className="mt-4 inline-flex items-center gap-3 px-5 py-2.5 rounded-2xl bg-white border border-slate-200 shadow-sm">
                      <div className="w-11 h-11 rounded-full bg-slate-50 border border-slate-200 p-1 overflow-hidden flex items-center justify-center">
                        {resolveMediaUrl(session.last_action_payload?.team?.logo) ? (
                          <img
                            src={resolveMediaUrl(session.last_action_payload?.team?.logo) || ""}
                            alt={session.last_action_payload?.team?.short_name}
                            className="w-full h-full object-cover rounded-full"
                          />
                        ) : (
                          <span className="font-display font-bold text-teal-800">
                            {session.last_action_payload?.team?.short_name}
                          </span>
                        )}
                      </div>
                      <span className="font-display text-2xl font-extrabold text-slate-900">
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
                className="surface-elevated rounded-3xl p-8 sm:p-10 text-center border-2 border-red-200 bg-gradient-to-b from-white to-red-50/40"
              >
                <span className="inline-flex items-center gap-2 px-5 py-1.5 rounded-full bg-red-600 text-white font-display text-sm font-bold uppercase tracking-widest">
                  <XCircle className="w-4 h-4" /> UNSOLD
                </span>
                <h2 className="mt-4 font-display text-3xl font-extrabold text-slate-900">
                  {session.last_action_payload?.player?.full_name}
                </h2>
                <p className="mt-1 text-base text-slate-600">
                  {session.last_action_payload?.player?.player_code} •{" "}
                  {session.last_action_payload?.player?.role_display} • Base Price{" "}
                  {formatCurrency(session.last_action_payload?.player?.base_price, sym)}
                </p>
                <p className="mt-3 text-sm text-slate-500">
                  Player moved to the unsold list for re-auction if enabled.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="standby-card"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="surface-elevated rounded-3xl p-10 text-center"
              >
                <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center mx-auto mb-4">
                  <Trophy className="w-8 h-8 text-teal-700" />
                </div>
                <h2 className="font-display text-3xl font-extrabold text-slate-900">
                  {tournament.name}
                </h2>
                <p className="mt-2 text-base text-slate-600">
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
        <section className="bg-white border-t border-slate-200 px-4 sm:px-6 py-3 shrink-0">
          <div className="max-w-7xl mx-auto flex flex-col gap-2.5">
            {/* Row 1: Selected Team Bid Bar + Flexible Increment */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              {/* Selected Team Summary + Prev/Next Buttons */}
              <div className="flex items-center gap-2.5 flex-wrap">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      teams.length > 0 &&
                      setSelectedTeamIndex((prev) => (prev - 1 + teams.length) % teams.length)
                    }
                    className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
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
                    className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700"
                    title="Next Team (Right Arrow)"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {selectedTeam ? (
                  <div className="flex items-center gap-2.5 text-sm">
                    <span className="px-2.5 py-1 rounded-lg bg-teal-700 text-white font-display font-bold">
                      {selectedTeam.short_name}
                    </span>
                    <span className="text-slate-600">
                      Purse:{" "}
                      <strong className="text-slate-900">
                        {formatCurrency(selectedTeam.remaining_purse, sym)}
                      </strong>
                    </span>
                    <span className="hidden sm:inline text-slate-300">|</span>
                    <span className="hidden sm:inline text-slate-600">
                      Max Bid:{" "}
                      <strong className="text-teal-700">
                        {formatCurrency(selectedTeam.max_bid_allowed, sym)}
                      </strong>
                    </span>
                    <span className="hidden md:inline text-slate-300">|</span>
                    <span className="hidden md:inline text-slate-600">
                      Squad:{" "}
                      <strong>
                        {selectedTeam.players_purchased}/{selectedTeam.squad_size}
                      </strong>
                    </span>
                  </div>
                ) : (
                  <span className="text-sm text-slate-500">No approved teams</span>
                )}
              </div>

              {/* Flexible Increment Chips + Exact Bid Input + Place Bid Button */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[1000, 2000, 5000, 10000, 25000].map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => {
                      setBidStep(inc);
                      setExactBidInput("");
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      exactBidInput === "" && bidStep === inc
                        ? "bg-teal-700 text-white border-teal-700"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    +{formatCurrency(inc, sym)}
                  </button>
                ))}

                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={exactBidInput}
                  onChange={(e) => setExactBidInput(e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="Exact ₹..."
                  className="w-28 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-teal-600"
                />

                <button
                  type="button"
                  disabled={!selectedTeamCanBid}
                  onClick={handlePlaceBidForSelected}
                  title={
                    selectedTeam && !selectedTeamCanBid
                      ? highest_bidder?.team_id === selectedTeam.team_id
                        ? "Already the leading team"
                        : `Exceeds max bid (${formatCurrency(selectedTeam.max_bid_allowed, sym)})`
                      : "Place bid for selected team"
                  }
                  className="px-4 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:text-slate-500 text-white font-semibold text-sm inline-flex items-center gap-1.5 transition"
                >
                  <Gavel className="w-4 h-4" />
                  Bid {formatCurrency(targetBidAmount, sym)}
                  {selectedTeam ? ` (${selectedTeam.short_name})` : ""}
                </button>
              </div>
            </div>

            {/* Row 2: Main Operator Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {!isLive && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runAction("start", {}, "Auction started!")}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Play className="w-4 h-4" /> Start Auction
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAction("next-player", {}, "Next player loaded")}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <SkipForward className="w-4 h-4" /> Next Player
                </button>

                <button
                  type="button"
                  onClick={() => setQueueOpen(true)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Users className="w-4 h-4 text-teal-700" /> Player Queue ({counts.remaining_count})
                </button>

                <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden">
                  <button
                    type="button"
                    disabled={busy || !highest_bidder}
                    onClick={() => runAction("adjust-bid", { direction: "DOWN", step: bidStep })}
                    className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <Minus className="w-3.5 h-3.5" /> Bid
                  </button>
                  <button
                    type="button"
                    disabled={busy || !highest_bidder}
                    onClick={() => runAction("adjust-bid", { direction: "UP", step: bidStep })}
                    className="px-3 py-2 bg-white hover:bg-slate-50 border-l border-slate-300 text-slate-700 text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" /> Bid
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy || !current_player || !highest_bidder}
                  onClick={() => {
                    if (!current_player || !highest_bidder) return;
                    setConfirmState({
                      open: true,
                      title: "Confirm SOLD",
                      message: `Sell ${current_player.full_name} to ${highest_bidder.short_name} (${highest_bidder.team_name}) for ${formatCurrency(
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
                          `SOLD! ${current_player.full_name} → ${highest_bidder.short_name}`
                        );
                      },
                    });
                  }}
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <CheckCircle2 className="w-4 h-4" /> SOLD
                </button>

                <button
                  type="button"
                  disabled={busy || !current_player}
                  onClick={() => {
                    if (!current_player) return;
                    setConfirmState({
                      open: true,
                      title: "Mark Player UNSOLD",
                      message: `Mark ${current_player.full_name} as UNSOLD?`,
                      confirmLabel: "Mark Unsold",
                      variant: "danger",
                      action: async () => {
                        setConfirmState(null);
                        await runAction("unsold", {}, `${current_player.full_name} marked UNSOLD`);
                      },
                    });
                  }}
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <XCircle className="w-4 h-4" /> Unsold
                </button>

                <button
                  type="button"
                  disabled={busy || !current_player}
                  onClick={() => runAction("skip", {}, "Player skipped")}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-1 disabled:opacity-40"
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
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium inline-flex items-center gap-1 disabled:opacity-40"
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
                  className="px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-40"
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
                  className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <Power className="w-3.5 h-3.5" /> End
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* COMPACT HORIZONTAL TEAM FOOTER (Team Logos & Short Names ONLY) */}
      <footer className="bg-white border-t border-slate-200 px-4 sm:px-6 py-3 shrink-0">
        <div className="max-w-7xl mx-auto flex items-center gap-3">
          {showOperatorControls && (
            <span className="hidden lg:inline-flex items-center gap-1 text-xs font-medium text-slate-400 shrink-0">
              Use <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-mono text-[11px]">←</kbd>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-mono text-[11px]">→</kbd>
            </span>
          )}

          <div className="flex-1 flex items-center gap-2.5 overflow-x-auto py-0.5">
            {teams.length === 0 ? (
              <div className="text-sm text-slate-500">No approved teams registered yet.</div>
            ) : (
              teams.map((t, idx) => {
                const logo = resolveMediaUrl(t.logo);
                const isLeading = highest_bidder?.team_id === t.team_id;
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
                    className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border shrink-0 transition-all ${
                      isLeading
                        ? "bg-amber-50 border-amber-400 ring-2 ring-amber-300/60 shadow-sm"
                        : isSelected
                        ? "bg-teal-50 border-teal-600 ring-2 ring-teal-500/30 shadow-sm"
                        : "bg-slate-50 border-slate-200 hover:border-slate-300"
                    } ${showOperatorControls ? "cursor-pointer" : "cursor-default"}`}
                  >
                    <div className="w-9 h-9 rounded-full bg-white border border-slate-200 p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                      {logo ? (
                        <img
                          src={logo}
                          alt={t.short_name}
                          className="w-full h-full object-cover rounded-full"
                        />
                      ) : (
                        <span className="font-display text-xs font-extrabold text-teal-800">
                          {t.short_name}
                        </span>
                      )}
                    </div>
                    <span
                      className={`font-display text-sm sm:text-base font-extrabold tracking-wide ${
                        isLeading
                          ? "text-amber-900"
                          : isSelected
                          ? "text-teal-900"
                          : "text-slate-800"
                      }`}
                    >
                      {t.short_name}
                    </span>
                    {isLeading && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" title="Leading Team" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </footer>

      {/* SLIDE-OVER PLAYER QUEUE DRAWER (Operator Only — keeps stage clean) */}
      <AnimatePresence>
        {queueOpen && isAuthorizedOperator && (
          <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.2 }}
              className="bg-white w-full max-w-md h-full shadow-2xl border-l border-slate-200 flex flex-col"
            >
              <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900">Player Queue</h3>
                  <p className="text-xs text-slate-500">Select any player to bring onto the stage</p>
                </div>
                <button
                  type="button"
                  onClick={() => setQueueOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 border-b border-slate-200 space-y-2.5">
                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
                  {(["UPCOMING", "SOLD", "UNSOLD"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setQueueTab(tab)}
                      className={`py-1.5 rounded-md text-xs font-semibold transition ${
                        queueTab === tab
                          ? "bg-white text-teal-800 shadow-sm"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {tab === "UPCOMING" ? "Queue" : tab}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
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
                  <div className="text-center py-10 text-sm text-slate-500">No players found.</div>
                ) : (
                  filteredQueue.map((p) => {
                    const isCurrent = p.id === current_player?.id;
                    const pPhoto = resolveMediaUrl(p.photo);
                    return (
                      <div
                        key={p.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                          isCurrent
                            ? "bg-teal-50 border-teal-300"
                            : "bg-white border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0">
                            {pPhoto ? (
                              <img
                                src={pPhoto}
                                alt={p.full_name}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs font-bold text-teal-800">
                                {p.full_name[0]}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">
                              <span className="text-teal-700 font-mono text-xs mr-1.5">
                                {p.player_code}
                              </span>
                              {p.full_name}
                            </div>
                            <div className="text-xs text-slate-500 truncate">
                              {p.role_display} • Base {formatCurrency(p.base_price, sym)}
                            </div>
                            {p.auction_status === "SOLD" && (
                              <div className="text-xs font-semibold text-emerald-700">
                                Sold → {p.sold_to_team_name} ({formatCurrency(p.sold_price, sym)})
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {p.auction_status === "SOLD" ? (
                            <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-bold">
                              SOLD
                            </span>
                          ) : p.auction_status === "UNSOLD" ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                runAction("reauction", { player_id: p.id }, "Moved back to queue");
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Re-bid
                            </button>
                          ) : isCurrent ? (
                            <span className="px-2.5 py-1 rounded-md bg-teal-700 text-white text-xs font-bold">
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
                              className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1"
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
