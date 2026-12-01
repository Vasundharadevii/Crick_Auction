import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Award, CheckCircle2, Gavel, Pause, Shield, Trophy, XCircle } from "lucide-react";
import { useAuctionSocket } from "../hooks/useAuctionSocket";
import {
  CRICKET_PLAYER_FALLBACK,
  CRICKET_TEAM_FALLBACK,
  formatCurrency,
  resolveMediaUrl,
} from "../services/api";
import { PlayerDisplaySettings } from "../types";
import { DEFAULT_DISPLAY_SETTINGS } from "../components/auction/AuctionQuickDrawers";
import { TopTeamLogoBar, BottomSoldPlayerTicker } from "../components/broadcast/BroadcastTickers";
import { CelebrationBurst } from "../components/broadcast/CelebrationBurst";

const SafeImg: React.FC<{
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

function getInitials(name?: string | null): string {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function getLotBadge(code?: string | null, id?: number): string {
  if (code) {
    const m = code.match(/(\d+)$/);
    return m ? m[1].padStart(3, "0") : code;
  }
  return id ? String(id).padStart(3, "0") : "";
}

const TIER_STYLES: Record<string, { label: string; cls: string }> = {
  STAR: {
    label: "STAR PLAYER",
    cls: "bg-[#2c2109] text-amber-200 border-amber-300/80",
  },
  GOLD: {
    label: "GOLD PLAYER",
    cls: "bg-[#28210a] text-yellow-100 border-yellow-300/75",
  },
  SILVER: {
    label: "SILVER PLAYER",
    cls: "bg-[#112a5c] text-sky-100 border-sky-300/70",
  },
};

export const LiveOverlayPage: React.FC = () => {
  const { tournamentId } = useParams<{ tournamentId: string }>();
  const { state, connected, loading, error, remoteSelectedTeamId } = useAuctionSocket(tournamentId);

  // Scale 1920x1080 broadcast canvas cleanly to any viewport (1.0x native inside 1920x1080 OBS)
  const [scale, setScale] = useState<number>(() => {
    if (typeof window === "undefined") return 1;
    return Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  });

  // Trigger a clean golden highlight flash whenever the live bid amount increases
  const [bidFlashKey, setBidFlashKey] = useState<number>(0);
  const [soldBurstKey, setSoldBurstKey] = useState<number>(0);
  const prevBidRef = useRef<number | null>(null);
  const prevPlayerIdRef = useRef<number | null>(null);
  const prevSoldSigRef = useRef<string>("");

  // Enforce true transparent background for OBS Studio Browser Source
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const root = document.getElementById("root");

    const prevHtmlBg = html.style.background;
    const prevBodyBg = body.style.background;
    const prevBodyBgColor = body.style.backgroundColor;
    const prevBodyOverflow = body.style.overflow;
    const prevRootBg = root?.style.background || "";

    html.style.background = "transparent";
    body.style.background = "transparent";
    body.style.backgroundColor = "transparent";
    body.style.overflow = "hidden";
    if (root) root.style.background = "transparent";

    return () => {
      html.style.background = prevHtmlBg;
      body.style.background = prevBodyBg;
      body.style.backgroundColor = prevBodyBgColor;
      body.style.overflow = prevBodyOverflow;
      if (root) root.style.background = prevRootBg;
    };
  }, []);

  useEffect(() => {
    const updateScale = () => {
      setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    };
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  const currentPlayerId = state?.current_player?.id ?? null;
  const currentBidVal = state?.session?.current_bid ?? 0;
  const soldActionSig =
    state && state.session.last_action_type === "SOLD" && !state.current_player
      ? `${state.session.last_action_payload?.player?.id || ""}-${state.session.updated_at}`
      : "";

  useEffect(() => {
    if (soldActionSig && soldActionSig !== prevSoldSigRef.current) {
      prevSoldSigRef.current = soldActionSig;
      setSoldBurstKey((k) => k + 1);
    } else if (!soldActionSig) {
      prevSoldSigRef.current = "";
    }
  }, [soldActionSig]);

  useEffect(() => {
    if (currentPlayerId !== prevPlayerIdRef.current) {
      prevPlayerIdRef.current = currentPlayerId;
      prevBidRef.current = currentBidVal;
      return;
    }
    if (
      currentPlayerId !== null &&
      prevBidRef.current !== null &&
      currentBidVal !== prevBidRef.current &&
      currentBidVal > 0
    ) {
      setBidFlashKey((k) => k + 1);
    }
    prevBidRef.current = currentBidVal;
  }, [currentPlayerId, currentBidVal]);

  if (loading && !state) {
    return (
      <div className="fixed inset-0 bg-transparent pointer-events-none select-none overflow-hidden" />
    );
  }

  if (error || !state) {
    return (
      <div className="fixed inset-0 bg-transparent pointer-events-none select-none flex items-end justify-center pb-10">
        <div className="px-6 py-3 rounded-xl bg-[#071433]/92 border border-amber-400/60 text-white font-display text-sm tracking-wider uppercase shadow-2xl">
          ArenaOS Broadcast Overlay — Waiting for live auction connection...
        </div>
      </div>
    );
  }

  const { tournament, session, settings, counts, teams } = state;
  const currentPlayer = state.current_player;
  const highestBidder = state.highest_bidder;
  const sym = tournament.currency_symbol || "₹";
  const tournamentLogo = resolveMediaUrl(tournament.logo);

  const displaySettings: PlayerDisplaySettings = {
    ...DEFAULT_DISPLAY_SETTINGS,
    ...(settings?.display_settings || {}),
  };

  const showSoldOverlay = session.last_action_type === "SOLD" && !currentPlayer;
  const showUnsoldOverlay = session.last_action_type === "UNSOLD" && !currentPlayer;
  const isPaused = session.status === "PAUSED";
  const isCompleted = session.status === "COMPLETED";

  const soldPayload = showSoldOverlay ? session.last_action_payload : null;
  const unsoldPayload = showUnsoldOverlay ? session.last_action_payload : null;

  const activePlayer = currentPlayer || soldPayload?.player || unsoldPayload?.player || null;
  const remoteSelectedTeam =
    remoteSelectedTeamId != null
      ? teams.find((t) => t.team_id === remoteSelectedTeamId) || null
      : null;

  const bidsPlacedCount = state.current_player_bids?.length || 0;
  const tierKey = (activePlayer?.category_tier || "SILVER").toUpperCase();
  const tierMeta = TIER_STYLES[tierKey] || TIER_STYLES.SILVER;
  const lotLabel = getLotBadge(activePlayer?.player_code, activePlayer?.id);

  const hasStats = Boolean(
    activePlayer &&
      (Number(activePlayer.matches || 0) > 0 ||
        Number(activePlayer.runs || 0) > 0 ||
        Number(activePlayer.wickets || 0) > 0)
  );

  // Build enabled player spec chips dynamically from tournament display settings
  const specItems: Array<{ label: string; value: string }> = [];
  if (activePlayer) {
    if (displaySettings.show_role && activePlayer.role_display) {
      specItems.push({ label: "ROLE", value: activePlayer.role_display });
    }
    if (displaySettings.show_batting_style && activePlayer.batting_style_display) {
      specItems.push({ label: "BAT", value: activePlayer.batting_style_display });
    }
    if (displaySettings.show_bowling_style && activePlayer.bowling_style_display) {
      specItems.push({ label: "BOWL", value: activePlayer.bowling_style_display });
    }
    if (displaySettings.show_age && activePlayer.age) {
      specItems.push({ label: "AGE", value: `${activePlayer.age} YRS` });
    }
    if (displaySettings.show_city && activePlayer.city) {
      specItems.push({ label: "CITY", value: activePlayer.city });
    }
    if (displaySettings.show_stats && hasStats) {
      specItems.push({
        label: "STATS",
        value: `${activePlayer.matches}M • ${activePlayer.runs}R • ${activePlayer.wickets}W`,
      });
    }
  }

  const displayBidAmount = showSoldOverlay
    ? Number(soldPayload?.final_price || 0)
    : highestBidder && session.current_bid > 0
    ? session.current_bid
    : activePlayer
    ? Number(activePlayer.base_price || 0)
    : 0;

  const displayTeam = showSoldOverlay
    ? soldPayload?.team
      ? {
          id: soldPayload.team.id,
          name: soldPayload.team.name,
          short_name: soldPayload.team.short_name,
          logo: resolveMediaUrl(soldPayload.team.logo),
        }
      : null
    : highestBidder
    ? {
        id: highestBidder.team_id,
        name: highestBidder.team_name,
        short_name: highestBidder.short_name,
        logo: resolveMediaUrl(highestBidder.logo),
      }
    : null;

  return (
    <div className="fixed inset-0 bg-transparent overflow-hidden flex items-center justify-center pointer-events-none select-none">
      {/* Festive SOLD Celebration Animation — triggers ONLY on SOLD verdict */}
      <CelebrationBurst triggerKey={soldBurstKey} />

      {/* Fixed 1920x1080 Broadcast Safe Canvas (scales seamlessly to OBS & preview windows) */}
      <div
        style={{
          width: 1920,
          height: 1080,
          transform: `scale(${scale})`,
          transformOrigin: "center center",
        }}
        className="relative bg-transparent shrink-0 text-white"
      >
        {/* ================================================================= */}
        {/* TOP TEAM LOGO SCROLLING BAR (Logos Only, Seamless Infinite Loop)  */}
        {/* ================================================================= */}
        <div className="absolute top-0 inset-x-0 z-20">
          <TopTeamLogoBar teams={teams} />
        </div>

        {/* ================================================================= */}
        {/* TOP-LEFT BROADCAST BUG (Big Tournament Logo Top-Left Corner)      */}
        {/* ================================================================= */}
        <div
          style={{
            background:
              "linear-gradient(90deg, rgba(7, 20, 51, 0.96) 0%, rgba(13, 35, 86, 0.94) 60%, rgba(7, 20, 51, 0.95) 100%)",
          }}
          className="absolute top-[94px] left-12 flex items-center gap-4 px-5 py-3 rounded-2xl border-2 border-[#e5b732] shadow-[0_14px_34px_rgba(2,8,24,0.65)]"
        >
          <div className="w-20 h-20 rounded-2xl bg-white border-2 border-[#f2c43c] p-1.5 flex items-center justify-center overflow-hidden shrink-0 shadow-md">
            <SafeImg
              src={tournamentLogo}
              alt={tournament.name}
              className="w-full h-full object-contain"
              fallback={<Trophy className="w-10 h-10 text-[#163d8a]" />}
            />
          </div>
          <div className="pr-2 border-r border-blue-300/25">
            <div className="font-display text-[22px] font-extrabold uppercase tracking-[0.06em] leading-none text-white">
              {tournament.name}
            </div>
            <div className="text-[12px] font-bold uppercase tracking-[0.22em] text-[#f4ca44] mt-1">
              ArenaOS • {tournament.season} Auction
            </div>
          </div>
          <div className="flex items-center gap-2.5 pl-1">
            <span
              className={`w-3 h-3 rounded-full ${
                isPaused
                  ? "bg-amber-400"
                  : isCompleted
                  ? "bg-sky-400"
                  : connected
                  ? "bg-rose-500 animate-pulse"
                  : "bg-amber-400"
              }`}
            />
            <span className="font-display text-[14px] font-extrabold uppercase tracking-[0.2em] text-white">
              {isPaused ? "PAUSED" : isCompleted ? "COMPLETED" : "LIVE"}
            </span>
          </div>
        </div>

        {/* ================================================================= */}
        {/* LARGE TOURNAMENT LOGO OPENING BANNER (Big Logo Only)              */}
        {/* ================================================================= */}
        <AnimatePresence>
          {!activePlayer && session.status === "NOT_STARTED" && (
            <motion.div
              key="overlay-start-logo"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.4 }}
              className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none"
            >
              <div className="w-[340px] h-[340px] rounded-[40px] bg-white border-4 border-[#f2c43c] p-5 shadow-[0_24px_72px_rgba(242,196,60,0.45)] flex items-center justify-center overflow-hidden">
                <SafeImg
                  src={tournamentLogo}
                  alt={tournament.name}
                  className="w-full h-full object-contain"
                  fallback={<Trophy className="w-36 h-36 text-[#163d8a]" />}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ================================================================= */}
        {/* MAIN IPL-STYLE LOWER-THIRD AUCTION PICKER                         */}
        {/* Lifted cleanly above the Bottom Sold Player Scrolling Footer      */}
        {/* ================================================================= */}
        <div className="absolute inset-x-12 bottom-[68px]">
          <AnimatePresence mode="wait">
            {activePlayer ? (
              <motion.div
                key={`player-${activePlayer.id}-${showSoldOverlay ? "sold" : showUnsoldOverlay ? "unsold" : "live"}`}
                initial={{ opacity: 0, y: 42, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 28, scale: 0.985 }}
                transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                className="relative flex items-end"
              >
                {/* --------------------------------------------------------- */}
                {/* LEFT ANCHOR: PROMINENT REGISTERED PLAYER PORTRAIT         */}
                {/* --------------------------------------------------------- */}
                <motion.div
                  key={`portrait-${activePlayer.id}`}
                  initial={{ opacity: 0, x: -24 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.38, ease: "easeOut" }}
                  className="relative z-20 -mr-5 mb-0 shrink-0"
                >
                  <div className="p-[5px] rounded-[20px] bg-gradient-to-br from-[#c08710] via-[#fff2b2] to-[#b57e0e] shadow-[0_18px_46px_rgba(2,8,24,0.82)]">
                    <div className="w-[262px] h-[338px] rounded-[15px] overflow-hidden bg-gradient-to-b from-[#173b84] via-[#0e2458] to-[#061230] relative">
                      {/* Serial / Lot Plaque */}
                      {displaySettings.show_serial_number && lotLabel && (
                        <div className="absolute top-3 left-3 z-20 px-3.5 py-1 rounded-md ipl-gold-btn font-display text-[14px] font-black uppercase tracking-[0.14em]">
                          {lotLabel}
                        </div>
                      )}

                      <SafeImg
                        src={resolveMediaUrl(activePlayer.photo) || CRICKET_PLAYER_FALLBACK}
                        alt={activePlayer.full_name}
                        className="w-full h-full object-cover object-top"
                        fallback={
                          <img
                            src={CRICKET_PLAYER_FALLBACK}
                            alt={activePlayer.full_name}
                            className="w-full h-full object-cover object-top"
                          />
                        }
                      />

                      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#061230]/85 to-transparent" />

                      {/* Base Price Strip anchored at portrait foot */}
                      {displaySettings.show_base_price && (
                        <div className="absolute inset-x-3 bottom-3 z-20 px-3 py-1.5 rounded-lg bg-[#06122f]/90 border border-[#e5b732]/60 flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-200">
                            BASE
                          </span>
                          <span className="font-display text-[17px] font-extrabold text-[#f7cb45] tabular-nums">
                            {formatCurrency(activePlayer.base_price, sym)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>

                {/* --------------------------------------------------------- */}
                {/* MAIN BROADCAST LOWER-THIRD BAR (IDENTITY + LIVE BIDDING)  */}
                {/* --------------------------------------------------------- */}
                <div
                  style={{
                    background:
                      "linear-gradient(90deg, rgba(7, 21, 54, 0.97) 0%, rgba(13, 37, 92, 0.96) 52%, rgba(7, 20, 51, 0.98) 100%)",
                  }}
                  className="relative z-10 flex-1 h-[292px] rounded-2xl overflow-hidden border-2 border-[#e5b732] shadow-[0_22px_54px_rgba(2,8,24,0.82)] flex items-stretch"
                >
                  {/* Subtle top metallic gold accent trim */}
                  <div className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#c08710] via-[#fff3b8] to-[#c08710]" />

                  {/* CENTER SECTION: PLAYER IDENTITY & ENABLED DETAILS */}
                  <div className="flex-1 min-w-0 pl-12 pr-8 py-6 flex flex-col justify-between">
                    {/* Top Row: Broadcast Status + Category + Overseas */}
                    <div className="flex items-center gap-3 flex-wrap">
                      {showSoldOverlay ? (
                        <span className="inline-flex items-center gap-2 px-4 py-1 rounded-md bg-emerald-500 text-slate-950 font-display text-[15px] font-black uppercase tracking-[0.18em]">
                          <CheckCircle2 className="w-4 h-4" /> SOLD
                        </span>
                      ) : showUnsoldOverlay ? (
                        <span className="inline-flex items-center gap-2 px-4 py-1 rounded-md bg-rose-600 text-white font-display text-[15px] font-black uppercase tracking-[0.18em]">
                          <XCircle className="w-4 h-4" /> UNSOLD
                        </span>
                      ) : isPaused ? (
                        <span className="inline-flex items-center gap-2 px-4 py-1 rounded-md bg-amber-400 text-slate-950 font-display text-[14px] font-black uppercase tracking-[0.18em]">
                          <Pause className="w-4 h-4" /> AUCTION PAUSED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2 px-4 py-1 rounded-md bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-display text-[14px] font-black uppercase tracking-[0.18em]">
                          <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
                          LIVE BIDDING
                        </span>
                      )}

                      {showSoldOverlay && soldPayload?.is_rtm && (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-md bg-[#f4ca44] text-slate-950 font-display text-[14px] font-black uppercase tracking-[0.16em]">
                          <Award className="w-4 h-4" /> RTM MATCHED
                        </span>
                      )}

                      {displaySettings.show_category && (
                        <span
                          className={`px-3.5 py-1 rounded-md border font-display text-[13px] font-extrabold uppercase tracking-[0.16em] ${tierMeta.cls}`}
                        >
                          {activePlayer.category_tier_display ||
                            activePlayer.category_name ||
                            tierMeta.label}
                        </span>
                      )}

                      {displaySettings.show_overseas && activePlayer.is_overseas && (
                        <span className="px-3 py-1 rounded-md bg-[#232266] border border-indigo-300/75 text-indigo-100 font-display text-[13px] font-extrabold uppercase tracking-[0.14em]">
                          OVERSEAS
                        </span>
                      )}

                      {displaySettings.show_serial_number && activePlayer.player_code && (
                        <span className="ml-auto font-mono text-[14px] font-bold tracking-[0.14em] text-blue-200/80">
                          {activePlayer.player_code}
                        </span>
                      )}
                    </div>

                    {/* Hero Player Name */}
                    <div className="my-1">
                      <h1 className="font-display text-[54px] font-extrabold uppercase tracking-[0.04em] leading-[1.06] text-white truncate drop-shadow-[0_3px_10px_rgba(2,8,24,0.85)]">
                        {activePlayer.full_name}
                      </h1>
                    </div>

                    {/* Dynamic Spec Strip (Respects Organizer Player Display Settings) */}
                    <div className="flex items-center flex-wrap gap-3 pt-2 border-t border-blue-300/20">
                      {specItems.map((item) => (
                        <div
                          key={item.label}
                          className="px-3.5 py-1.5 rounded-lg bg-[#061331]/80 border border-blue-300/25 flex items-center gap-2"
                        >
                          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#f4ca44]">
                            {item.label}
                          </span>
                          <span
                            className={`font-display whitespace-nowrap ${
                              item.label === "ROLE"
                                ? "text-[22px] font-black uppercase tracking-[0.06em] text-[#f4ca44]"
                                : "text-[16px] font-bold text-white"
                            }`}
                          >
                            {item.value}
                          </span>
                        </div>
                      ))}

                      {specItems.length === 0 && (
                        <div className="text-[14px] font-semibold uppercase tracking-[0.18em] text-blue-200/75">
                          {tournament.name} • Round {session.current_round}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* RIGHT SECTION: GIANT BID AMOUNT + BIDDING TEAM MODULE */}
                  <div className="w-[575px] shrink-0 bg-gradient-to-b from-[#0a1d4a] via-[#071538] to-[#050f29] border-l-2 border-[#e5b732]/75 px-7 py-5 flex flex-col justify-between relative overflow-hidden">
                    {/* Golden Bid-Increase Flash Overlay */}
                    <AnimatePresence>
                      {bidFlashKey > 0 && !showSoldOverlay && !showUnsoldOverlay && (
                        <motion.div
                          key={bidFlashKey}
                          initial={{ opacity: 0.72, x: "-100%" }}
                          animate={{ opacity: 0, x: "120%" }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.65, ease: "easeOut" }}
                          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-[#fff2b2]/40 to-transparent skew-x-[-18deg]"
                        />
                      )}
                    </AnimatePresence>

                    {/* Top Status Ribbon */}
                    <div className="flex items-center justify-between gap-3 relative z-10">
                      <div className="ipl-gold-ribbon px-6 py-1 font-display text-[13px] font-black uppercase tracking-[0.22em]">
                        {showSoldOverlay
                          ? "FINAL SOLD PRICE"
                          : showUnsoldOverlay
                          ? "BASE PRICE"
                          : highestBidder && session.current_bid > 0
                          ? "CURRENT HIGHEST BID"
                          : displaySettings.show_base_price
                          ? "BASE PRICE"
                          : "OPENING BID"}
                      </div>

                      {!showSoldOverlay && !showUnsoldOverlay && (
                        <span className="text-[13px] font-bold uppercase tracking-[0.16em] text-blue-200/90 tabular-nums">
                          {String(bidsPlacedCount).padStart(2, "0")} BIDS
                        </span>
                      )}
                    </div>

                    {/* Giant Animated Bid Amount */}
                    <div className="relative z-10 my-1">
                      <motion.div
                        key={`amt-${displayBidAmount}-${showSoldOverlay ? "s" : showUnsoldOverlay ? "u" : "l"}`}
                        initial={{ scale: 1.06, opacity: 0.9 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 320, damping: 24 }}
                        style={{ transformOrigin: "left center" }}
                        className={`font-display text-[72px] font-extrabold leading-none tracking-tight tabular-nums ${
                          showUnsoldOverlay ? "text-rose-200/85" : "ipl-gold-text"
                        }`}
                      >
                        {showSoldOverlay || highestBidder || displaySettings.show_base_price
                          ? formatCurrency(displayBidAmount, sym)
                          : "OPEN"}
                      </motion.div>
                    </div>

                    {/* Bidding / Winning Team Row (Smooth Transition on Team Change) */}
                    <div className="relative z-10 pt-3 border-t border-amber-300/30 min-h-[76px] flex items-center">
                      {showUnsoldOverlay ? (
                        <div className="flex items-center gap-3 text-rose-200">
                          <XCircle className="w-8 h-8 text-rose-400 shrink-0" />
                          <div>
                            <div className="font-display text-[22px] font-extrabold uppercase tracking-[0.12em] text-white">
                              PLAYER UNSOLD
                            </div>
                            <div className="text-[12px] uppercase tracking-[0.18em] text-rose-200/85">
                              No Winning Bid • Round {session.current_round}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <AnimatePresence mode="wait">
                          {displayTeam ? (
                            <motion.div
                              key={`team-${displayTeam.id}`}
                              initial={{ opacity: 0, y: 12 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -12 }}
                              transition={{ duration: 0.24, ease: "easeOut" }}
                              className="flex items-center gap-4 w-full min-w-0"
                            >
                              <div className="w-16 h-16 rounded-full bg-white border-2 border-[#f2c43c] p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-lg">
                                <SafeImg
                                  src={displayTeam.logo || CRICKET_TEAM_FALLBACK}
                                  alt={displayTeam.short_name}
                                  className="w-full h-full object-contain rounded-full"
                                  fallback={
                                    <img
                                      src={CRICKET_TEAM_FALLBACK}
                                      alt={displayTeam.short_name}
                                      className="w-full h-full object-contain rounded-full"
                                    />
                                  }
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#f4ca44]">
                                  {showSoldOverlay ? "SOLD TO FRANCHISE" : "LEADING BIDDER"}
                                </div>
                                <div className="font-display text-[29px] font-extrabold text-white leading-tight truncate">
                                  {displayTeam.name}
                                </div>
                              </div>
                              <div className="px-3 py-1 rounded-lg bg-blue-600/80 border border-[#f4ca44]/80 font-display text-[15px] font-black tracking-wider text-white shrink-0">
                                {displayTeam.short_name}
                              </div>
                            </motion.div>
                          ) : (
                            <motion.div
                              key="no-team-yet"
                              initial={{ opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              className="flex items-center justify-between w-full"
                            >
                              <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-full bg-[#102658] border border-blue-300/35 flex items-center justify-center">
                                  <Gavel className="w-6 h-6 text-[#f4ca44]" />
                                </div>
                                <div>
                                  <div className="font-display text-[22px] font-extrabold uppercase tracking-[0.14em] text-white">
                                    OPEN FOR BIDS
                                  </div>
                                  <div className="text-[12px] uppercase tracking-[0.18em] text-blue-200/80">
                                    Awaiting opening paddle
                                  </div>
                                </div>
                              </div>
                              {remoteSelectedTeam && (
                                <div className="px-3.5 py-1.5 rounded-lg bg-[#102658] border border-amber-300/50 text-right">
                                  <div className="text-[10px] uppercase tracking-wider text-blue-200">
                                    On Deck
                                  </div>
                                  <div className="font-display text-[15px] font-extrabold text-[#f4ca44]">
                                    {remoteSelectedTeam.short_name}
                                  </div>
                                </div>
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      )}
                    </div>
                  </div>
                </div>

                {/* --------------------------------------------------------- */}
                {/* DRAMATIC BROADCAST STAMP FOR SOLD / UNSOLD                */}
                {/* --------------------------------------------------------- */}
                <AnimatePresence>
                  {showSoldOverlay && (
                    <motion.div
                      key="sold-stamp"
                      initial={{ scale: 2.2, opacity: 0, rotate: -18 }}
                      animate={{ scale: 1, opacity: 1, rotate: -10 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ type: "spring", stiffness: 280, damping: 18 }}
                      className="pointer-events-none absolute -top-12 right-[485px] z-30 px-9 py-2.5 rounded-xl bg-emerald-600/95 border-[3px] border-[#fff3b8] shadow-[0_14px_36px_rgba(2,8,24,0.85)]"
                    >
                      <div className="font-display text-[40px] font-black uppercase tracking-[0.22em] text-white leading-none">
                        SOLD!
                      </div>
                    </motion.div>
                  )}

                  {showUnsoldOverlay && (
                    <motion.div
                      key="unsold-stamp"
                      initial={{ scale: 2.1, opacity: 0, rotate: -14 }}
                      animate={{ scale: 1, opacity: 1, rotate: -8 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      transition={{ type: "spring", stiffness: 280, damping: 18 }}
                      className="pointer-events-none absolute -top-12 right-[485px] z-30 px-8 py-2.5 rounded-xl bg-rose-600/95 border-[3px] border-rose-200 shadow-[0_14px_36px_rgba(2,8,24,0.85)]"
                    >
                      <div className="font-display text-[36px] font-black uppercase tracking-[0.2em] text-white leading-none">
                        UNSOLD
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ) : session.status === "NOT_STARTED" ? null : (
              /* =========================================================== */
              /* CLEAN WAITING-FOR-PLAYER / STANDBY LOWER-THIRD BAR          */
              /* Zero Fake Data — Shows Only Real Tournament Counts          */
              /* =========================================================== */
              <motion.div
                key="waiting-bar"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                transition={{ duration: 0.3 }}
                style={{
                  background:
                    "linear-gradient(90deg, rgba(7, 21, 54, 0.96) 0%, rgba(13, 37, 92, 0.95) 55%, rgba(7, 20, 51, 0.97) 100%)",
                }}
                className="w-full rounded-2xl border-2 border-[#e5b732] px-9 py-6 shadow-[0_20px_50px_rgba(2,8,24,0.8)] flex items-center justify-between gap-8"
              >
                <div className="flex items-center gap-5 min-w-0">
                  <div className="w-16 h-16 rounded-2xl bg-[#091a42] border-2 border-[#f2c43c] p-1 flex items-center justify-center overflow-hidden shrink-0">
                    <SafeImg
                      src={tournamentLogo}
                      alt={tournament.name}
                      className="w-full h-full object-cover rounded-xl"
                      fallback={<Trophy className="w-8 h-8 text-[#f2c43c]" />}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold uppercase tracking-[0.24em] text-[#f4ca44]">
                      {isCompleted
                        ? "AUCTION CONCLUDED"
                        : isPaused
                        ? "AUCTION PAUSED"
                        : "NEXT LOT COMING UP"}
                    </div>
                    <div className="font-display text-[38px] font-extrabold uppercase tracking-[0.04em] text-white leading-tight truncate">
                      {tournament.name}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="px-5 py-3 rounded-xl bg-[#061331]/85 border border-blue-300/25 text-center min-w-[120px]">
                    <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-200/80 flex items-center justify-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-[#f4ca44]" /> TEAMS
                    </div>
                    <div className="font-display text-[32px] font-extrabold text-white leading-none mt-1 tabular-nums">
                      {teams.length}
                    </div>
                  </div>
                  <div className="px-5 py-3 rounded-xl bg-[#061331]/85 border border-emerald-400/35 text-center min-w-[120px]">
                    <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-300">
                      SOLD
                    </div>
                    <div className="font-display text-[32px] font-extrabold text-emerald-300 leading-none mt-1 tabular-nums">
                      {counts.sold_count}
                    </div>
                  </div>
                  <div className="px-5 py-3 rounded-xl bg-[#061331]/85 border border-rose-400/35 text-center min-w-[120px]">
                    <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-rose-300">
                      UNSOLD
                    </div>
                    <div className="font-display text-[32px] font-extrabold text-rose-300 leading-none mt-1 tabular-nums">
                      {counts.unsold_count}
                    </div>
                  </div>
                  <div className="px-5 py-3 rounded-xl bg-[#061331]/85 border border-amber-300/40 text-center min-w-[130px]">
                    <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#f4ca44]">
                      REMAINING
                    </div>
                    <div className="font-display text-[32px] font-extrabold text-[#f4ca44] leading-none mt-1 tabular-nums">
                      {counts.remaining_count}
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ================================================================= */}
        {/* BOTTOM SOLD PLAYER SCROLLING FOOTER (Player Name (Team Name))     */}
        {/* ================================================================= */}
        <div className="absolute bottom-0 inset-x-0 z-20">
          <BottomSoldPlayerTicker
            soldPlayers={state.sold_players_ticker || []}
            tournamentName={tournament.name}
          />
        </div>
      </div>
    </div>
  );
};
